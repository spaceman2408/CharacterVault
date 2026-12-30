import type { CharacterBook, LorebookEntry } from '../../../db/characterTypes';
import { getEntryOrder } from '../../LorebookConverter';
import { entryName } from '../../../utils/lorebookEntryName';

/** SillyTavern's numeric world_info_position. */
export const WI_POSITION = {
  before: 0,
  after: 1,
  anTop: 2,
  anBottom: 3,
  atDepth: 4,
  emTop: 5,
  emBottom: 6,
  outlet: 7,
} as const;
export type WorldInfoPosition = (typeof WI_POSITION)[keyof typeof WI_POSITION];

export type WorldInfoTrigger = 'normal' | 'continue' | 'impersonate' | 'swipe' | 'regenerate' | 'quiet';

export type MatchSource = 'persona' | 'description' | 'personality' | 'scenario' | 'creatorNotes' | 'depthPrompt';

export interface WorldInfoBookSource {
  /** `card` for the character's own book, otherwise the vault lorebook id. */
  sourceId: string;
  book: CharacterBook;
}

export interface WorldInfoEntry {
  /** Stable across generations: `source:entryId`. */
  key: string;
  label: string;
  raw: LorebookEntry;
  keys: string[];
  secondaryKeys: string[];
  selective: boolean;
  selectiveLogic: 0 | 1 | 2 | 3;
  constant: boolean;
  content: string;
  order: number;
  position: WorldInfoPosition;
  depth: number;
  role: 0 | 1 | 2;
  caseSensitive: boolean | null;
  matchWholeWords: boolean | null;
  useGroupScoring: boolean | null;
  scanDepth: number | null;
  bookRecursive: boolean | null;
  probability: number;
  useProbability: boolean;
  excludeRecursion: boolean;
  preventRecursion: boolean;
  delayUntilRecursion: number;
  groups: string[];
  groupOverride: boolean;
  groupWeight: number;
  ignoreBudget: boolean;
  sticky: number;
  cooldown: number;
  delay: number;
  triggers: WorldInfoTrigger[];
  matchSources: MatchSource[];
}

type Ext = Record<string, unknown>;

/** SillyTavern lorebook JSON keeps camelCase extension keys; card books use snake_case. */
function extValue(ext: Ext, camel: string, snake: string): unknown {
  return ext[camel] !== undefined ? ext[camel] : ext[snake];
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asBool(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function positive(value: unknown): number {
  const n = asNumber(value);
  return n !== null && n > 0 ? Math.floor(n) : 0;
}

const CURATED_POSITION: Record<string, WorldInfoPosition> = {
  before_char: WI_POSITION.before,
  after_char: WI_POSITION.after,
  before_example: WI_POSITION.emTop,
  after_example: WI_POSITION.emBottom,
  at_depth: WI_POSITION.atDepth,
};

/** The editor only shows five positions; an imported Author's Note or outlet slot survives in `_st_position`. */
function positionOf(entry: LorebookEntry, ext: Ext): WorldInfoPosition {
  const curated = CURATED_POSITION[entry.position ?? 'before_char'] ?? WI_POSITION.before;
  const stored = asNumber(ext._st_position);
  if (stored === WI_POSITION.anTop && curated === WI_POSITION.before) return WI_POSITION.anTop;
  if (stored === WI_POSITION.anBottom && curated === WI_POSITION.after) return WI_POSITION.anBottom;
  if (stored === WI_POSITION.outlet && curated === WI_POSITION.after) return WI_POSITION.outlet;
  return curated;
}

const TRIGGERS = new Set<string>(['normal', 'continue', 'impersonate', 'swipe', 'regenerate', 'quiet']);

const MATCH_SOURCE_KEYS: [MatchSource, string, string][] = [
  ['persona', 'matchPersonaDescription', 'match_persona_description'],
  ['description', 'matchCharacterDescription', 'match_character_description'],
  ['personality', 'matchCharacterPersonality', 'match_character_personality'],
  ['scenario', 'matchScenario', 'match_scenario'],
  ['creatorNotes', 'matchCreatorNotes', 'match_creator_notes'],
  ['depthPrompt', 'matchCharacterDepthPrompt', 'match_character_depth_prompt'],
];

function cleanList(list: unknown): string[] {
  return Array.isArray(list) ? list.filter((k): k is string => typeof k === 'string' && k.trim() !== '') : [];
}

export function toWorldInfoEntry(source: WorldInfoBookSource, entry: LorebookEntry): WorldInfoEntry {
  const ext: Ext = entry.extensions ?? {};
  const role = asNumber(entry.role ?? extValue(ext, 'role', 'role'));
  const logic = entry.selectiveLogic ?? asNumber(extValue(ext, 'selectiveLogic', 'selective_logic'));
  const probability = asNumber(entry.probability ?? ext.probability);
  const groupWeight = asNumber(extValue(ext, 'groupWeight', 'group_weight'));
  const group = extValue(ext, 'group', 'group');
  const delayUntil = entry.delayUntilRecursion ?? extValue(ext, 'delayUntilRecursion', 'delay_until_recursion');
  const triggers = cleanList(ext.triggers).filter((t): t is WorldInfoTrigger => TRIGGERS.has(t));

  return {
    key: `${source.sourceId}:${entry.id}`,
    label: entryName(entry) || `Entry ${entry.id}`,
    raw: entry,
    keys: cleanList(entry.keys),
    secondaryKeys: cleanList(entry.secondary_keys),
    selective: entry.selective === true,
    selectiveLogic: logic === 1 || logic === 2 || logic === 3 ? logic : 0,
    constant: entry.constant === true,
    content: entry.content ?? '',
    order: getEntryOrder(entry),
    position: positionOf(entry, ext),
    depth: Math.max(0, Math.floor(asNumber(entry.depth ?? ext.depth) ?? 4)),
    role: role === 1 || role === 2 ? role : 0,
    // Importing and creating entries both store false when nothing was chosen, so only true overrides the preset.
    caseSensitive: (entry.case_sensitive ?? extValue(ext, 'caseSensitive', 'case_sensitive')) === true || null,
    matchWholeWords: entry.matchWholeWords ?? asBool(extValue(ext, 'matchWholeWords', 'match_whole_words')),
    useGroupScoring: asBool(extValue(ext, 'useGroupScoring', 'use_group_scoring')),
    scanDepth: asNumber(extValue(ext, 'scanDepth', 'scan_depth')),
    bookRecursive: typeof source.book.recursive_scanning === 'boolean' ? source.book.recursive_scanning : null,
    probability: probability === null ? 100 : Math.min(100, Math.max(0, probability)),
    useProbability: entry.useProbability ?? asBool(ext.useProbability) ?? true,
    excludeRecursion: (entry.excludeRecursion ?? extValue(ext, 'excludeRecursion', 'exclude_recursion')) === true,
    preventRecursion: (entry.preventRecursion ?? extValue(ext, 'preventRecursion', 'prevent_recursion')) === true,
    delayUntilRecursion: delayUntil === true ? 1 : positive(delayUntil),
    groups:
      typeof group === 'string'
        ? group
            .split(',')
            .map((g) => g.trim())
            .filter(Boolean)
        : [],
    groupOverride: extValue(ext, 'groupOverride', 'group_override') === true,
    groupWeight: groupWeight === null ? 100 : Math.max(0, groupWeight),
    ignoreBudget: extValue(ext, 'ignoreBudget', 'ignore_budget') === true,
    sticky: positive(ext.sticky),
    cooldown: positive(ext.cooldown),
    delay: positive(ext.delay),
    triggers,
    matchSources: MATCH_SOURCE_KEYS.filter(([, camel, snake]) => extValue(ext, camel, snake) === true).map(
      ([sourceName]) => sourceName,
    ),
  };
}

/** Enabled entries from every book, each book's scan depth applied when the entry has none of its own. */
export function collectEntries(sources: readonly WorldInfoBookSource[]): WorldInfoEntry[] {
  const entries: WorldInfoEntry[] = [];
  for (const source of sources) {
    const bookDepth = asNumber(source.book.scan_depth);
    for (const raw of source.book.entries ?? []) {
      if (raw.enabled === false) continue;
      const entry = toWorldInfoEntry(source, raw);
      if (entry.scanDepth === null && bookDepth !== null) entry.scanDepth = bookDepth;
      entries.push(entry);
    }
  }
  return entries;
}
