import type { ChatWorldInfoSettings } from '../../../db/characterTypes';
import { contentMatchesKey } from '../../../components/editor/lorebook/recursionGraph';
import { estimateTokens } from '../../AIService';
import type { MatchSource, WorldInfoEntry, WorldInfoTrigger } from './entries';
import type { TimedStatus } from './timedEffects';

export interface ScanMessage {
  name: string;
  text: string;
}

export interface WorldInfoScanInput {
  entries: readonly WorldInfoEntry[];
  /** Oldest first, macros already filled. */
  messages: readonly ScanMessage[];
  settings: ChatWorldInfoSettings;
  contextLength: number;
  trigger: WorldInfoTrigger;
  /** Scanned for every entry, whatever its scan depth. */
  guide?: string;
  timed?: ReadonlyMap<string, TimedStatus>;
  matchTexts?: Partial<Record<MatchSource, string>>;
  /** Fills macros in keys and content. */
  macro?: (text: string) => string;
  random?: () => number;
}

export interface WorldInfoActivation {
  entry: WorldInfoEntry;
  reason: string;
  source?: string;
  recursionLevel?: number;
  /** Key of the entry whose text matched. */
  parent?: string;
  /** False when it stayed on from an earlier message (sticky), so it starts no new timer. */
  fresh: boolean;
  content: string;
  tokens: number;
}

export interface WorldInfoSkip {
  entry: WorldInfoEntry;
  reason: string;
}

export interface WorldInfoScanResult {
  /** Insertion order: lower `order` first. */
  activated: WorldInfoActivation[];
  skipped: WorldInfoSkip[];
  steps: number;
  recursionSteps: number;
  dropped: number;
  budget: number;
  tokens: number;
}

interface Candidate extends Pick<WorldInfoActivation, 'entry' | 'reason' | 'source' | 'recursionLevel' | 'parent'> {
  sticky: boolean;
  score: number;
}

/** Keeps one message's text from matching into the next. */
const MESSAGE_SEPARATOR = '\n\x01';

function byOrderDesc(a: WorldInfoEntry, b: WorldInfoEntry): number {
  return b.order - a.order;
}

export function worldInfoBudget(settings: ChatWorldInfoSettings, contextLength: number): number {
  const budget = Math.max(1, Math.round(settings.budgetPercent * contextLength / 100));
  return settings.budgetCap > 0 ? Math.min(budget, settings.budgetCap) : budget;
}

export function scanWorldInfo(input: WorldInfoScanInput): WorldInfoScanResult {
  const { settings, messages, trigger } = input;
  const macro = input.macro ?? ((text: string) => text);
  const random = input.random ?? Math.random;
  const timed = input.timed ?? new Map<string, TimedStatus>();
  const matchTexts = input.matchTexts ?? {};
  const priority = (entry: WorldInfoEntry) => {
    if (settings.insertionStrategy === 'evenly') return 0;
    return Number(entry.key.startsWith('card:') === (settings.insertionStrategy === 'character'));
  };
  const compare = (a: WorldInfoEntry, b: WorldInfoEntry) => priority(b) - priority(a) || byOrderDesc(a, b);
  const sorted = [...input.entries].sort(compare);

  const depthCache = new Map<number, string>();
  const chatText = (depth: number) => {
    const clamped = Math.max(0, Math.min(depth, messages.length));
    let text = depthCache.get(clamped);
    if (text === undefined) {
      text = messages
        .slice(messages.length - clamped)
        .map((m) => (settings.includeNames && m.name ? `${m.name}: ${m.text}` : m.text))
        .join(MESSAGE_SEPARATOR);
      depthCache.set(clamped, text);
    }
    return text;
  };

  const activated = new Map<string, WorldInfoActivation>();
  const skipped = new Map<string, WorldInfoSkip>();
  const failedChance = new Set<string>();
  type ScanText = { text: string; source: string; parent?: string };
  const recursionBuffer: ScanText[] = [];
  const budget = worldInfoBudget(settings, input.contextLength);
  const maxDelayLevel = Math.max(0, ...sorted.map((e) => e.delayUntilRecursion));
  let tokens = 0;
  let dropped = 0;
  let recursionSteps = 0;
  let recursing = false;
  let recursionLevel = 0;
  let extraDepth = 0;
  let steps = 0;

  const skip = (entry: WorldInfoEntry, reason: string) => skipped.set(entry.key, { entry, reason });

  const sourceLabels: Record<MatchSource, string> = {
    persona: 'Persona', description: 'Description', personality: 'Personality',
    scenario: 'Scenario', creatorNotes: 'Creator notes', depthPrompt: 'Depth prompt',
  };

  const textFor = (entry: WorldInfoEntry): ScanText[] => {
    const text = chatText(entry.scanDepth ?? (settings.scanDepth + extraDepth));
    const parts = text ? [{ text, source: 'Chat' }] : [];
    if (input.guide) parts.push({ text: input.guide, source: 'Guide' });
    if (recursing) parts.push(...recursionBuffer);
    for (const sourceName of entry.matchSources) {
      const extra = matchTexts[sourceName];
      if (extra) parts.push({ text: extra, source: sourceLabels[sourceName] });
    }
    return parts;
  };

  const match = (entry: WorldInfoEntry, texts: ScanText[], key: string) => {
    const options = {
      caseSensitive: entry.caseSensitive ?? settings.caseSensitive,
      matchWholeWords: entry.matchWholeWords ?? settings.matchWholeWords,
    };
    const filled = macro(key);
    const hit = texts.find(({ text }) => contentMatchesKey(text, filled, options));
    return hit && { key: filled, source: hit.source, parent: hit.parent };
  };

  for (;;) {
    steps += 1;
    if (recursing) recursionSteps += 1;
    const candidates: Candidate[] = [];

    for (const entry of sorted) {
      if (activated.has(entry.key) || failedChance.has(entry.key)) continue;
      if (entry.triggers.length > 0 && !entry.triggers.includes(trigger)) {
        skip(entry, `only on ${entry.triggers.join(', ')}`);
        continue;
      }
      if (entry.delay > 0 && messages.length < entry.delay) {
        skip(entry, `delay: waits for ${entry.delay} messages`);
        continue;
      }
      const status = timed.get(entry.key);
      if (status?.sticky) {
        candidates.push({ entry, reason: 'sticky', sticky: true, score: Number.MAX_SAFE_INTEGER });
        continue;
      }
      if (status?.cooldown) {
        skip(entry, 'cooldown');
        continue;
      }
      if (entry.delayUntilRecursion > 0 && (!recursing || recursionLevel < entry.delayUntilRecursion)) {
        if (!recursing) skip(entry, 'waits for recursion');
        continue;
      }
      if (recursing && (entry.excludeRecursion || entry.bookRecursive === false) && !entry.constant) continue;
      if (entry.position === 7) {
        skip(entry, 'outlet entries are not inserted');
        continue;
      }
      if (entry.constant) {
        candidates.push({ entry, reason: 'constant', sticky: false, score: 0 });
        continue;
      }

      const texts = textFor(entry);
      const primaryMatches = entry.keys.map((key) => match(entry, texts, key)).filter((hit) => hit !== undefined);
      const primary = primaryMatches[0];
      if (!primary) {
        skip(entry, 'no matching key');
        continue;
      }

      const secondary = entry.selective ? entry.secondaryKeys : [];
      const secondaryMatches = secondary.map((key) => match(entry, texts, key)).filter((hit) => hit !== undefined);
      const secondaryHits = secondaryMatches.length;
      if (secondary.length > 0) {
        const logic = entry.selectiveLogic;
        const passed =
          logic === 0
            ? secondaryHits > 0
            : logic === 1
              ? secondaryHits < secondary.length
              : logic === 2
                ? secondaryHits === 0
                : secondaryHits === secondary.length;
        if (!passed) {
          skip(entry, `"${primary.key}" matched, secondary keys did not`);
          continue;
        }
      }
      const sources = [primary.source, ...secondaryMatches.map((hit) => `"${hit.key}" in ${hit.source}`)];
      candidates.push({
        entry,
        reason: `"${primary.key}"`,
        source: sources.join(' · '),
        recursionLevel: recursing ? recursionLevel : undefined,
        parent: primary.parent,
        sticky: false,
        score: primaryMatches.length + secondaryHits,
      });
    }

    const kept = applyInclusionGroups(candidates, activated, settings, random, skip);
    const added: WorldInfoActivation[] = [];
    for (const candidate of kept.sort((a, b) => Number(b.sticky) - Number(a.sticky))) {
      const { entry } = candidate;
      if (!candidate.sticky && entry.useProbability && entry.probability < 100) {
        if (random() * 100 >= entry.probability) {
          failedChance.add(entry.key);
          skip(entry, `${entry.probability}% chance missed`);
          continue;
        }
      }
      const content = macro(entry.content);
      const entryTokens = estimateTokens(content);
      if (!entry.ignoreBudget && (dropped > 0 || tokens + entryTokens >= budget)) {
        dropped += 1;
        skip(entry, 'over the world info budget');
        continue;
      }
      tokens += entryTokens;
      const { reason, source, recursionLevel: level, parent } = candidate;
      const activation = { entry, reason, source, recursionLevel: level, parent, fresh: !candidate.sticky, content, tokens: entryTokens };
      activated.set(entry.key, activation);
      skipped.delete(entry.key);
      added.push(activation);
    }

    if (settings.maxRecursionSteps > 0 && steps >= settings.maxRecursionSteps) break;
    const canRecurse = settings.recursive;
    const sources = added.filter((a) => !a.entry.preventRecursion && a.content);
    if (canRecurse && dropped === 0 && sources.length > 0) {
      recursing = true;
      recursionLevel += 1;
      recursionBuffer.push(...sources.map((a) => ({ text: a.content, source: `Entry “${a.entry.label}”`, parent: a.entry.key })));
      continue;
    }
    if (canRecurse && dropped === 0 && recursionLevel < maxDelayLevel) {
      recursing = true;
      recursionLevel += 1;
      continue;
    }
    const deepest = settings.scanDepth + extraDepth;
    if (
      settings.minActivations > 0 &&
      activated.size < settings.minActivations &&
      dropped === 0 &&
      (settings.maxDepth === 0 || deepest < settings.maxDepth) &&
      deepest < messages.length
    ) {
      depthCache.clear();
      extraDepth += 1;
      recursing = false;
      continue;
    }
    break;
  }

  return {
    activated: [...activated.values()].sort((a, b) => a.entry.order - b.entry.order),
    skipped: [...skipped.values()],
    steps,
    recursionSteps,
    dropped,
    budget,
    tokens,
  };
}

/**
 * One winner per inclusion group: a sticky member beats the rest, then the best key score (when
 * scoring is on), then the highest-order override, else a pick weighted by group weight.
 */
function applyInclusionGroups(
  candidates: Candidate[],
  activated: ReadonlyMap<string, WorldInfoActivation>,
  settings: ChatWorldInfoSettings,
  random: () => number,
  skip: (entry: WorldInfoEntry, reason: string) => void,
): Candidate[] {
  const removed = new Set<string>();
  const groups = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    for (const group of candidate.entry.groups) {
      const list = groups.get(group);
      if (list) list.push(candidate);
      else groups.set(group, [candidate]);
    }
  }

  for (const [group, members] of groups) {
    const lose = (list: Candidate[]) => {
      for (const member of list) {
        if (removed.has(member.entry.key)) continue;
        removed.add(member.entry.key);
        skip(member.entry, `lost inclusion group "${group}"`);
      }
    };
    const alreadyWon = [...activated.values()].some((a) => a.entry.groups.includes(group));
    if (alreadyWon) {
      lose(members.filter((m) => !m.sticky));
      continue;
    }
    let pool = members.filter((m) => !removed.has(m.entry.key));
    if (pool.length <= 1) continue;

    const sticky = pool.filter((m) => m.sticky);
    if (sticky.length > 0) {
      lose(pool.filter((m) => !m.sticky));
      continue;
    }
    if (pool.some((m) => m.entry.useGroupScoring ?? settings.useGroupScoring)) {
      const best = Math.max(...pool.map((m) => m.score));
      lose(pool.filter((m) => m.score < best));
      pool = pool.filter((m) => m.score === best);
    }
    const overrides = pool.filter((m) => m.entry.groupOverride);
    let winner: Candidate;
    if (overrides.length > 0) {
      winner = overrides.reduce((best, m) => (m.entry.order > best.entry.order ? m : best));
    } else {
      const total = pool.reduce((sum, m) => sum + m.entry.groupWeight, 0);
      let roll = random() * total;
      winner = pool[pool.length - 1];
      for (const member of pool) {
        roll -= member.entry.groupWeight;
        if (roll < 0) {
          winner = member;
          break;
        }
      }
    }
    lose(pool.filter((m) => m !== winner));
  }

  return candidates.filter((c) => !removed.has(c.entry.key));
}
