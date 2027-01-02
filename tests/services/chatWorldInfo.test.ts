import { describe, expect, it } from 'vitest';
import type { CharacterBook, ChatWorldInfoSettings, LorebookEntry, VaultChatNode } from '../../src/db/characterTypes';
import { DEFAULT_CHAT_WORLD_INFO, DEFAULT_SETTINGS } from '../../src/db/characterTypes';
import { buildChatPrompt, cloneDefaultChatPreset, resolveChatWorldInfo } from '../../src/services/chat';
import {
  buildInsertions,
  collectEntries,
  replayTimedEffects,
  scanWorldInfo,
  type ScanMessage,
  type WorldInfoScanInput,
} from '../../src/services/chat/worldInfo';

let nextId = 0;
function entry(patch: Partial<LorebookEntry> = {}): LorebookEntry {
  nextId += 1;
  return { id: nextId, keys: [], content: `content ${nextId}`, extensions: {}, enabled: true, ...patch };
}

function book(entries: LorebookEntry[], patch: Partial<CharacterBook> = {}): CharacterBook {
  return { entries, extensions: {}, ...patch };
}

const settings = (patch: Partial<ChatWorldInfoSettings> = {}): ChatWorldInfoSettings => ({
  ...DEFAULT_CHAT_WORLD_INFO,
  ...patch,
});

function chat(...texts: string[]): ScanMessage[] {
  return texts.map((text, i) => ({ name: i % 2 === 0 ? 'Sam' : 'Ava', text }));
}

function scan(entries: LorebookEntry[], messages: ScanMessage[], patch: Partial<WorldInfoScanInput> = {}) {
  return scanWorldInfo({
    entries: collectEntries([{ sourceId: 'card', book: book(entries) }]),
    messages,
    settings: settings(),
    contextLength: 8192,
    trigger: 'normal',
    random: () => 0,
    ...patch,
  });
}

const fired = (result: ReturnType<typeof scan>) => result.activated.map((a) => a.content);

describe('world info scan', () => {
  it('activates on primary keys and constants, ignoring disabled entries', () => {
    const result = scan(
      [
        entry({ keys: ['dragon'], content: 'Dragons breathe fire.' }),
        entry({ keys: ['castle'], content: 'Castle.' }),
        entry({ constant: true, content: 'Always.' }),
        entry({ keys: ['dragon'], content: 'Off.', enabled: false }),
      ],
      chat('A DRAGON appears'),
    );
    expect(fired(result)).toEqual(['Dragons breathe fire.', 'Always.']);
    expect(result.activated[0].reason).toBe('"dragon"');
  });

  it('applies secondary key logic', () => {
    const base = { keys: ['sword'], selective: true, secondary_keys: ['red', 'blue'] };
    const text = chat('the red sword');
    expect(fired(scan([entry({ ...base, selectiveLogic: 0, content: 'any' })], text))).toEqual(['any']);
    expect(fired(scan([entry({ ...base, selectiveLogic: 3, content: 'all' })], text))).toEqual([]);
    expect(fired(scan([entry({ ...base, selectiveLogic: 1, content: 'notAll' })], text))).toEqual(['notAll']);
    expect(fired(scan([entry({ ...base, selectiveLogic: 2, content: 'notAny' })], text))).toEqual([]);
    const skipped = scan([entry({ ...base, selectiveLogic: 2 })], text).skipped;
    expect(skipped[0].reason).toContain('secondary keys did not');
  });

  it('ignores secondary keys when selective is off', () => {
    const result = scan([entry({ keys: ['sword'], secondary_keys: ['blue'], selectiveLogic: 3, content: 'x' })], chat('sword'));
    expect(fired(result)).toEqual(['x']);
  });

  it('honours case sensitivity, whole words and regex keys', () => {
    expect(fired(scan([entry({ keys: ['Rex'], case_sensitive: true, content: 'cs' })], chat('rex')))).toEqual([]);
    expect(fired(scan([entry({ keys: ['cat'], matchWholeWords: true, content: 'w' })], chat('concatenate')))).toEqual([]);
    expect(fired(scan([entry({ keys: ['cat'], content: 'p' })], chat('concatenate')))).toEqual(['p']);
    expect(fired(scan([entry({ keys: ['/dra?gon/'], content: 're' })], chat('dragon')))).toEqual(['re']);
  });

  it('applies the preset case setting unless the entry turns it on', () => {
    const run = (case_sensitive: boolean | null | undefined, caseSensitive: boolean) =>
      fired(scan([entry({ keys: ['Rex'], case_sensitive, content: 'hit' })], chat('rex'), { settings: settings({ caseSensitive }) }));
    for (const unset of [false, null, undefined]) {
      expect(run(unset, true)).toEqual([]);
      expect(run(unset, false)).toEqual(['hit']);
    }
    expect(run(true, false)).toEqual([]);
  });

  it('scans only the last scanDepth messages, with per-entry and per-book depth', () => {
    const messages = chat('dragon', 'nothing', 'still nothing');
    expect(fired(scan([entry({ keys: ['dragon'], content: 'd' })], messages))).toEqual([]);
    expect(fired(scan([entry({ keys: ['dragon'], content: 'd' })], messages, { settings: settings({ scanDepth: 3 }) }))).toEqual(['d']);
    const deep = entry({ keys: ['dragon'], content: 'deep', extensions: { scanDepth: 5 } });
    expect(fired(scan([deep], messages))).toEqual(['deep']);
    const fromBook = scanWorldInfo({
      entries: collectEntries([{ sourceId: 'b', book: book([entry({ keys: ['dragon'], content: 'bk' })], { scan_depth: 3 }) }]),
      messages,
      settings: settings(),
      contextLength: 8192,
      trigger: 'normal',
    });
    expect(fired(fromBook)).toEqual(['bk']);
  });

  it('scans names only when includeNames is on', () => {
    const e = entry({ keys: ['Sam:'], content: 'n' });
    expect(fired(scan([e], chat('hello')))).toEqual(['n']);
    expect(fired(scan([e], chat('hello'), { settings: settings({ includeNames: false }) }))).toEqual([]);
  });

  it('does not match a key across two messages', () => {
    expect(fired(scan([entry({ keys: ['ab cd'], content: 'x' })], chat('ab', 'cd')))).toEqual([]);
  });

  it('recurses into activated content, respecting exclude and prevent flags', () => {
    const entries = [
      entry({ keys: ['king'], content: 'The king lives in the castle.' }),
      entry({ keys: ['castle'], content: 'The castle has a moat.' }),
      entry({ keys: ['moat'], content: 'Moat.', excludeRecursion: true }),
    ];
    expect(fired(scan(entries, chat('the king')))).toEqual([
      'The king lives in the castle.',
      'The castle has a moat.',
    ]);
    expect(scan(entries, chat('the king')).activated[1]).toMatchObject({
      reason: '"castle"', source: 'Entry “king”', recursionLevel: 1, parent: `card:${entries[0].id}`,
    });
    expect(fired(scan(entries, chat('the king'), { settings: settings({ recursive: false }) }))).toEqual([
      'The king lives in the castle.',
    ]);
    const prevented = [entry({ keys: ['king'], content: 'castle', preventRecursion: true }), entry({ keys: ['castle'], content: 'c' })];
    expect(fired(scan(prevented, chat('king')))).toEqual(['castle']);
  });

  it('tracks the entry supplying a secondary key across recursion levels', () => {
    const result = scan([
      entry({ keys: ['king'], content: 'castle' }),
      entry({ comment: 'Fortress', keys: ['castle'], content: 'moat' }),
      entry({ keys: ['king'], selective: true, secondary_keys: ['moat'], content: 'guards' }),
    ], chat('king'));
    expect(result.activated[2]).toMatchObject({
      reason: '"king"', source: 'Chat · "moat" in Entry “Fortress”', recursionLevel: 2,
    });
  });

  it('stops after maxRecursionSteps', () => {
    const entries = [
      entry({ keys: ['a1'], content: 'a2' }),
      entry({ keys: ['a2'], content: 'a3' }),
      entry({ keys: ['a3'], content: 'a4' }),
    ];
    expect(fired(scan(entries, chat('a1'), { settings: settings({ maxRecursionSteps: 2 }) }))).toEqual(['a2', 'a3']);
    expect(fired(scan(entries, chat('a1')))).toEqual(['a2', 'a3', 'a4']);
  });

  it('holds delayUntilRecursion entries for a recursive pass, by level', () => {
    const delayed = entry({ keys: ['gem'], content: 'Gem lore.', delayUntilRecursion: true });
    const result = scan([delayed], chat('a gem'));
    expect(fired(result)).toEqual(['Gem lore.']);
    expect(result.activated[0]).toMatchObject({ reason: '"gem"', source: 'Chat', recursionLevel: 1 });
    const off = scan([delayed], chat('a gem'), { settings: settings({ recursive: false }) });
    expect(fired(off)).toEqual([]);
    expect(off.skipped[0].reason).toBe('waits for recursion');
    const levels = scan(
      [
        entry({ keys: ['gem'], content: 'second', extensions: { delayUntilRecursion: 2 } }),
        entry({ keys: ['gem'], content: 'first', delayUntilRecursion: true }),
      ],
      chat('gem'),
      { settings: settings({ maxRecursionSteps: 2 }) },
    );
    expect(fired(levels)).toEqual(['first']);
  });

  it('rolls probability once per entry', () => {
    const e = entry({ keys: ['x'], content: 'p', probability: 30, useProbability: true });
    expect(fired(scan([e], chat('x'), { random: () => 0.1 }))).toEqual(['p']);
    const missed = scan([e], chat('x'), { random: () => 0.5 });
    expect(fired(missed)).toEqual([]);
    expect(missed.skipped[0].reason).toBe('30% chance missed');
    expect(fired(scan([{ ...e, useProbability: false }], chat('x'), { random: () => 0.9 }))).toEqual(['p']);
  });

  it('drops entries past the budget, highest order kept first', () => {
    const long = 'word '.repeat(200);
    const result = scan(
      [
        entry({ keys: ['x'], content: `low ${long}`, insertion_order: 1 }),
        entry({ keys: ['x'], content: `high ${long}`, insertion_order: 9 }),
        entry({ keys: ['x'], content: 'free', insertion_order: 0, extensions: { ignoreBudget: true } }),
      ],
      chat('x'),
      { contextLength: 1000, settings: settings({ budgetPercent: 30 }) },
    );
    expect(result.budget).toBe(300);
    expect(result.activated.map((a) => a.content.split(' ')[0])).toEqual(['free', 'high']);
    expect(result.skipped.find((s) => s.entry.order === 1)?.reason).toBe('over the world info budget');
  });

  it('caps the budget', () => {
    expect(scan([], chat(), { contextLength: 100000, settings: settings({ budgetCap: 500 }) }).budget).toBe(500);
  });

  it('lists activations by insertion order', () => {
    const result = scan(
      [entry({ constant: true, content: 'b', insertion_order: 5 }), entry({ constant: true, content: 'a', insertion_order: 1 })],
      chat(),
    );
    expect(fired(result)).toEqual(['a', 'b']);
  });

  it('keeps one winner per inclusion group', () => {
    const group = (content: string, ext: Record<string, unknown>, order = 0) =>
      entry({ keys: ['x'], content, insertion_order: order, extensions: { group: 'g', ...ext } });
    expect(fired(scan([group('a', {}), group('b', {})], chat('x'), { random: () => 0 })).length).toBe(1);
    expect(fired(scan([group('a', {}, 1), group('b', { groupOverride: true }, 5)], chat('x')))).toEqual(['b']);
    const weighted = scan([group('a', { groupWeight: 1 }), group('b', { groupWeight: 99 })], chat('x'), {
      random: () => 0.5,
    });
    expect(fired(weighted)).toEqual(['b']);
    const scored = scan([group('a', { useGroupScoring: true }), entry({ keys: ['x', 'y'], content: 'b', extensions: { group: 'g' } })], chat('x y'));
    expect(fired(scored)).toEqual(['b']);
  });

  it('respects generation triggers', () => {
    const e = entry({ constant: true, content: 't', extensions: { triggers: ['continue'] } });
    expect(fired(scan([e], chat()))).toEqual([]);
    expect(fired(scan([e], chat(), { trigger: 'continue' }))).toEqual(['t']);
  });

  it('matches card fields when an entry opts in', () => {
    const e = entry({ keys: ['pirate'], content: 'm', extensions: { matchCharacterDescription: true } });
    expect(fired(scan([e], chat('hi')))).toEqual([]);
    expect(fired(scan([e], chat('hi'), { matchTexts: { description: 'A pirate.' } }))).toEqual(['m']);
  });

  it('skips outlet entries', () => {
    expect(fired(scan([entry({ constant: true, position: 'after_char', extensions: { _st_position: 7 } })], chat()))).toEqual([]);
  });
});

describe('timed effects', () => {
  const entries = collectEntries([
    {
      sourceId: 'card',
      book: book([
        { id: 1, keys: ['dragon'], content: 'S', extensions: { sticky: 2 }, enabled: true },
        { id: 2, keys: ['dragon'], content: 'C', extensions: { cooldown: 2 }, enabled: true },
        { id: 3, keys: ['dragon'], content: 'D', extensions: { delay: 3 }, enabled: true },
        { id: 4, keys: ['dragon'], content: 'B', extensions: { sticky: 1, cooldown: 1 }, enabled: true },
      ]),
    },
  ]);
  const byKey = new Map(entries.map((e) => [e.key, e]));

  it('keeps sticky entries on and cooled-down entries off for their length', () => {
    const events = [{ chatLength: 2, keys: ['card:1', 'card:2'] }];
    expect(replayTimedEffects(events, byKey, 2).size).toBe(0);
    expect(replayTimedEffects(events, byKey, 3).get('card:1')).toEqual({ sticky: true, cooldown: false });
    expect(replayTimedEffects(events, byKey, 4).get('card:2')).toEqual({ sticky: false, cooldown: true });
    expect(replayTimedEffects(events, byKey, 5).size).toBe(0);
  });

  it('starts cooldown when sticky ends', () => {
    const events = [{ chatLength: 2, keys: ['card:4'] }];
    expect(replayTimedEffects(events, byKey, 3).get('card:4')).toEqual({ sticky: true, cooldown: false });
    expect(replayTimedEffects(events, byKey, 4).get('card:4')).toEqual({ sticky: false, cooldown: true });
    expect(replayTimedEffects(events, byKey, 5).size).toBe(0);
  });

  it('feeds sticky, cooldown and delay into the scan', () => {
    const timed = replayTimedEffects([{ chatLength: 2, keys: ['card:1', 'card:2'] }], byKey, 3);
    const result = scanWorldInfo({
      entries: entries.filter((e) => e.key !== 'card:4'),
      messages: chat('a', 'b', 'no keys here'),
      settings: settings(),
      contextLength: 8192,
      trigger: 'normal',
      timed,
    });
    expect(result.activated.map((a) => [a.content, a.reason, a.fresh])).toEqual([['S', 'sticky', false]]);
    const cool = scanWorldInfo({
      entries: entries.filter((e) => e.key === 'card:2' || e.key === 'card:3'),
      messages: chat('dragon', 'dragon'),
      settings: settings(),
      contextLength: 8192,
      trigger: 'normal',
      timed: replayTimedEffects([{ chatLength: 1, keys: ['card:2'] }], byKey, 2),
    });
    expect(cool.activated).toEqual([]);
    expect(cool.skipped.map((s) => s.reason).sort()).toEqual(['cooldown', 'delay: waits for 3 messages']);
  });
});

describe('world info insertions', () => {
  it('groups content by slot and depth/role', () => {
    const result = scan(
      [
        entry({ constant: true, content: 'before', position: 'before_char' }),
        entry({ constant: true, content: 'after', position: 'after_char' }),
        entry({ constant: true, content: 'emTop', position: 'before_example' }),
        entry({ constant: true, content: 'emBottom', position: 'after_example' }),
        entry({ constant: true, content: 'an', position: 'before_char', extensions: { _st_position: 2 } }),
        entry({ constant: true, content: 'd1', position: 'at_depth', depth: 1, role: 1 }),
        entry({ constant: true, content: 'd1b', position: 'at_depth', depth: 1, role: 1 }),
        entry({ constant: true, content: 'd0', position: 'at_depth', depth: 0 }),
      ],
      chat(),
    );
    const insertions = buildInsertions(result.activated);
    expect(insertions).toMatchObject({ before: 'before', after: 'after', emTop: 'emTop', emBottom: 'emBottom', anTop: 'an' });
    expect(insertions.depth).toEqual([
      { depth: 1, role: 1, content: 'd1\nd1b' },
      { depth: 0, role: 0, content: 'd0' },
    ]);
  });
});

describe('chat world info in the prompt', () => {
  function chatNode(id: string, index: number, text: string, activations?: string[]): VaultChatNode {
    return {
      id,
      chatId: 'c',
      parentId: null,
      role: index % 2 === 0 ? 'character' : 'user',
      swipes: [text],
      activeSwipe: 0,
      activations: activations ? [activations] : undefined,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
  }

  const character = (entries: LorebookEntry[]) => ({
    data: {
      spec: {
        name: 'Ava', description: 'Ava is a pilot.', personality: '', scenario: '', first_mes: '', mes_example: '',
        system_prompt: '', post_history_instructions: '', alternate_greetings: [], physical_description: '',
      },
      characterBook: book(entries),
    },
  });

  it('places entries in the prompt, at depth inside the history', () => {
    const preset = cloneDefaultChatPreset();
    const path = [chatNode('g', 0, 'Hello {{user}}'), chatNode('u', 1, 'Tell me about {{char}} and the dragon')];
    const names = { char: 'Ava', user: 'Sam' };
    const wi = resolveChatWorldInfo({
      character: character([
        entry({ keys: ['dragon'], content: '{{char}} fears dragons.', position: 'after_char' }),
        entry({ keys: ['Sam'], content: 'Depth note', position: 'at_depth', depth: 1, role: 0 }),
      ]),
      path,
      names,
      preset,
      contextLength: DEFAULT_SETTINGS.sampler.contextLength,
      trigger: 'normal',
    });
    expect(wi?.fresh).toHaveLength(2);
    const messages = buildChatPrompt({ spec: character([]).data.spec, path, names, preset, sampler: DEFAULT_SETTINGS.sampler, worldInfo: wi?.insertions });
    const contents = messages.map((m) => m.content);
    expect(contents).toContain('Ava fears dragons.');
    expect(contents.slice(-3)).toEqual(['Hello Sam', 'Depth note', 'Tell me about Ava and the dragon']);
  });

  it('scans the historical user name without changing the active persona', () => {
    const wi = resolveChatWorldInfo({
      character: character([
        entry({ keys: ['Lee'], content: 'Archive for {{user}}.', position: 'after_char' }),
      ]),
      path: [{ ...chatNode('g', 0, 'Hello {{user}}'), userName: 'Lee' }],
      names: { char: 'Ava', user: 'Sam' },
      preset: cloneDefaultChatPreset(),
      contextLength: DEFAULT_SETTINGS.sampler.contextLength,
      trigger: 'normal',
    });
    expect(wi?.insertions.after).toBe('Archive for Sam.');
  });

  it('replays sticky entries from earlier messages on the branch', () => {
    const preset = cloneDefaultChatPreset();
    const sticky = entry({ keys: ['dragon'], content: 'Sticky lore', extensions: { sticky: 4 } });
    const key = `card:${sticky.id}`;
    const path = [chatNode('g', 0, 'dragon', [key]), chatNode('u', 1, 'ok'), chatNode('c', 2, 'fine'), chatNode('u2', 3, 'so')];
    const wi = resolveChatWorldInfo({
      character: character([sticky]),
      path,
      names: { char: 'Ava', user: 'Sam' },
      preset,
      contextLength: DEFAULT_SETTINGS.sampler.contextLength,
      trigger: 'normal',
    });
    expect(wi?.scan.activated.map((a) => a.reason)).toEqual(['sticky']);
    expect(wi?.fresh).toEqual([]);
  });

  it('returns null when the card has no lorebook', () => {
    expect(
      resolveChatWorldInfo({
        character: character([]),
        path: [],
        names: { char: 'Ava', user: 'Sam' },
        preset: cloneDefaultChatPreset(),
        contextLength: DEFAULT_SETTINGS.sampler.contextLength,
        trigger: 'normal',
      }),
    ).toBeNull();
  });
});

describe('assembled chat prompt', () => {
  it('tags each message with its section and counts what fit', async () => {
    const { assembleChatPrompt } = await import('../../src/services/chat');
    const preset = cloneDefaultChatPreset();
    const nodes: VaultChatNode[] = ['Hi', 'Hello', 'A dragon!'].map((text, i) => ({
      id: `n${i}`,
      chatId: 'c',
      parentId: i === 0 ? null : `n${i - 1}`,
      role: i % 2 === 0 ? 'character' : 'user',
      swipes: [text],
      activeSwipe: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    }));
    const prompt = assembleChatPrompt({
      mode: 'swipe',
      character: {
        data: {
          spec: {
            name: 'Ava', description: 'A pilot.', personality: '', scenario: '', first_mes: '', mes_example: '',
            system_prompt: '', post_history_instructions: '', alternate_greetings: [], physical_description: '',
          },
          characterBook: book([entry({ keys: ['Hello'], content: 'Lore.', position: 'at_depth', depth: 0 })]),
        },
      },
      path: nodes,
      names: { char: 'Ava', user: 'Sam' },
      preset,
      sampler: DEFAULT_SETTINGS.sampler,
    });
    expect(prompt.parts.map((p) => p.section)).toEqual(['main', 'description', 'history', 'history', 'worldInfoDepth']);
    expect(prompt.history).toEqual({ included: 2, total: 2 });
    expect(prompt.tokens).toBe(prompt.parts.reduce((sum, p) => sum + p.tokens, 0));
    expect(prompt.inputBudget).toBeLessThan(DEFAULT_SETTINGS.sampler.contextLength);
    expect(prompt.worldInfo?.scan.activated[0].reason).toBe('"Hello"');
  });
});

it('limits minimum activation search without widening explicit depths', () => {
  const entries = [entry({ keys: ['old'], content: 'found' }), entry({ keys: ['old'], extensions: { scanDepth: 1 } })];
  const messages = chat('old', 'middle', 'last');
  const run = (maxDepth: number) => scan(entries, messages, {
    settings: settings({ scanDepth: 1, minActivations: 2, maxDepth }),
  });
  expect(run(2).steps).toBe(2);
  expect(fired(run(2))).toEqual([]);
  expect(fired(run(0))).toEqual(['found']);
});

it('rounds the percentage and prioritizes the selected source under budget pressure', () => {
  const entries = ['card', 'vault'].flatMap((sourceId) => collectEntries([{
    sourceId, book: book([entry({ constant: true, content: sourceId.repeat(5) })]),
  }]));
  const result = scan([], [], { entries, contextLength: 39, settings: settings({ insertionStrategy: 'global' }) });
  expect(result.budget).toBe(10);
  expect(result.dropped).toBe(1);
  expect(fired(result)).toEqual(['vault'.repeat(5)]);
});
