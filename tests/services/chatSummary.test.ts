import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type VaultChatNode } from '../../src/db/characterTypes';
import {
  assembleChatPrompt,
  buildChatTree,
  buildSummaryRequest,
  cloneDefaultChatPreset,
  foldSummaries,
  isSummary,
  readSummaryReply,
  resolveActivePath,
  resolveRange,
  suggestRange,
  summarizePrompt,
} from '../../src/services/chat';

function chain(count: number, text = (index: number) => `message ${index}`): VaultChatNode[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `n${index}`,
    chatId: 'c',
    parentId: index ? `n${index - 1}` : null,
    role: index % 2 ? 'user' as const : 'character' as const,
    swipes: [text(index)],
    activeSwipe: 0,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
  }));
}

function summarize(nodes: VaultChatNode[], start: number, end: number, text: string): VaultChatNode[] {
  return nodes.map((node, index) => (index === end ? { ...node, summary: { startId: `n${start}`, text } } : node));
}

const shape = (path: VaultChatNode[]) =>
  foldSummaries(path).map((item) => (isSummary(item) ? `${item.text}:${item.nodes.map((n) => n.id).join()}` : item.id));

const preset = cloneDefaultChatPreset();
const assemble = (path: VaultChatNode[], contextLength = 8192, extra: object = {}) =>
  assembleChatPrompt({
    mode: 'reply', path, names: { char: 'Ava', user: 'Sam' }, preset,
    sampler: { ...DEFAULT_SETTINGS.sampler, maxTokens: 100, contextLength },
    character: { data: { spec: { name: 'Ava', description: 'A pilot.' } } } as never,
    ...extra,
  });
const sent = (prompt: ReturnType<typeof assemble>) =>
  prompt.parts.filter((p) => p.section === 'history' || p.section === 'summary').map((p) => p.message.content);

describe('foldSummaries', () => {
  it('puts a summary in place of its messages', () => {
    expect(shape(summarize(chain(5), 1, 3, 'S'))).toEqual(['n0', 'S:n1,n2,n3', 'n4']);
    expect(shape(summarize(chain(3), 0, 2, 'S'))).toEqual(['S:n0,n1,n2']);
    expect(shape(summarize(chain(2), 1, 1, 'S'))).toEqual(['n0', 'S:n1']);
  });

  it('lets the later of two overlapping summaries win', () => {
    const nodes = summarize(summarize(chain(7), 0, 3, 'early'), 2, 5, 'late');
    expect(shape(nodes)).toEqual(['n0', 'n1', 'late:n2,n3,n4,n5', 'n6']);
    expect(shape(nodes.slice(0, 5))).toEqual(['early:n0,n1,n2,n3', 'n4']);
  });

  it('ignores a summary that is blank or starts off the branch', () => {
    expect(shape(summarize(chain(3), 0, 1, '  '))).toEqual(['n0', 'n1', 'n2']);
    expect(shape(summarize(chain(3), 9, 1, 'S'))).toEqual(['n0', 'n1', 'n2']);
    expect(shape(summarize(chain(3), 2, 1, 'S'))).toEqual(['n0', 'n1', 'n2']);
  });

  it('gives the originals to a branch that splits off inside the range', () => {
    const nodes = summarize(chain(5), 0, 3, 'S');
    const fork = { ...nodes[2], id: 'fork', parentId: 'n1' };
    const tree = buildChatTree([...nodes, fork]);
    expect(shape(resolveActivePath(tree, 'fork'))).toEqual(['n0', 'n1', 'fork']);
    expect(shape(resolveActivePath(tree, 'n4'))).toEqual(['S:n0,n1,n2,n3', 'n4']);
  });
});

describe('summaries in the prompt', () => {
  it('sends the summary as a system message instead of the originals', () => {
    const prompt = assemble(summarize(chain(4), 0, 2, '{{char}} met {{user}}.'));
    expect(sent(prompt)).toEqual(['Summary of earlier events:\nAva met Sam.', 'message 3']);
    expect(prompt.parts.find((p) => p.section === 'summary')?.message.role).toBe('system');
    expect(prompt.history).toEqual({ included: 1, total: 1 });
    expect(summarizePrompt(prompt)).toMatchObject({
      summaries: { included: 1, total: 1 },
      sections: expect.arrayContaining([expect.objectContaining({ section: 'summary', count: 1 })]),
    });
  });

  it('keeps every summary when the context fills up and drops the oldest messages', () => {
    const long = chain(40, (index) => `message ${index} ${'word '.repeat(40)}`);
    const nodes = summarize(summarize(long, 0, 7, 'First part.'), 8, 15, 'Second part.');
    const prompt = assemble(nodes, 1200);
    const contents = sent(prompt);
    expect(contents.slice(0, 2)).toEqual(['Summary of earlier events:\nFirst part.', 'Summary of earlier events:\nSecond part.']);
    expect(contents.at(-1)).toContain('message 39');
    expect(prompt.history.included).toBeLessThan(prompt.history.total);
    expect(prompt.tokens).toBeLessThanOrEqual(prompt.inputBudget);
  });

  it('drops the oldest summaries when they do not fit by themselves', () => {
    const big = 'word '.repeat(300);
    const nodes = summarize(summarize(chain(8), 0, 2, `old ${big}`), 3, 5, `new ${big}`);
    const prompt = assemble(nodes, 1100);
    expect(prompt.summaries).toEqual({ included: 1, total: 2 });
    expect(sent(prompt)[0]).toContain('new word');
    expect(sent(prompt).at(-1)).toBe('message 7');
  });

  it('still summarizes a range whose first or last message is hidden', () => {
    const nodes = summarize(chain(4), 0, 2, 'S').map((node, index) => (index < 3 ? { ...node, hidden: true } : node));
    expect(sent(assemble(nodes))).toEqual(['Summary of earlier events:\nS', 'message 3']);
  });

  it('counts a summary as one message for depth and lorebook scanning', () => {
    const nodes = summarize(chain(6, (index) => (index === 1 ? 'a dragon' : `message ${index}`)), 0, 3, 'They met a griffin.');
    const entry = (id: number, key: string) => ({ id, keys: [key], content: `${key} lore`, enabled: true, insertion_order: id, extensions: {} });
    const character = { data: { spec: { name: 'Ava' }, characterBook: { entries: [entry(1, 'dragon'), entry(2, 'griffin')], extensions: {} } } };
    const active = (scanDepth: number) =>
      assemble(nodes, 8192, { character, preset: { ...preset, worldInfo: { ...preset.worldInfo, scanDepth } } })
        .worldInfo?.scan.activated.map((a) => a.entry.label.includes('griffin') || a.entry.content.includes('griffin'));
    expect(active(3)).toEqual([true]);
    expect(active(2)).toEqual([]);
    const noted = assemble(nodes, 8192, { authorsNote: { text: 'NOTE', position: 'chat', depth: 3, role: 0 } });
    const inChat = noted.parts.filter((p) => ['history', 'summary', 'authorsNote'].includes(p.section)).map((p) => p.section);
    expect(inChat).toEqual(['authorsNote', 'summary', 'history', 'history']);
  });

  it('runs lorebook timers on the full chat', () => {
    const nodes = summarize(chain(6), 0, 3, 'S').map((node, index) => (index === 2 ? { ...node, activations: [['card:1']] } : node));
    const character = { data: { spec: { name: 'Ava' }, characterBook: { extensions: {}, entries: [
      { id: 1, keys: ['nothing'], content: 'Sticky', enabled: true, insertion_order: 0, extensions: { sticky: 10 } },
    ] } } };
    const plain = nodes.map((node) => ({ ...node, summary: undefined }));
    const count = (path: VaultChatNode[]) => assemble(path, 8192, { character }).worldInfo?.scan.activated.length;
    expect(count(plain)).toBe(1);
    expect(count(nodes)).toBe(1);
  });
});

describe('resolveRange', () => {
  const nodes = summarize(chain(8), 4, 5, 'S');
  const resolve = (startId: string, endId: string | null) => resolveRange(foldSummaries(nodes), { startId, endId });

  it('holds just the start until the end is picked', () => {
    expect(resolve('n1', null)).toMatchObject({ complete: false, nodes: [{ id: 'n1' }], ends: new Set(['n2', 'n3']) });
  });

  it('spans the start to the end', () => {
    const range = resolve('n1', 'n3');
    expect(range?.complete).toBe(true);
    expect(range?.nodes.map((n) => n.id)).toEqual(['n1', 'n2', 'n3']);
  });

  it('refuses an end before the start or past another summary', () => {
    expect(resolve('n2', 'n1')?.complete).toBe(false);
    expect(resolve('n1', 'n7')?.complete).toBe(false);
  });

  it('is gone when its start is summarized or on another branch', () => {
    expect(resolve('n4', 'n7')).toBeNull();
    expect(resolve('x', null)).toBeNull();
  });
});

describe('buildSummaryRequest', () => {
  const nodes = summarize(chain(8), 0, 1, '{{char}} met {{user}}.').map((node, index) => ({
    ...node,
    ...(index === 3 ? { userName: 'Kit' } : {}),
    ...(index === 4 ? { hidden: true } : {}),
    reasoning: ['secret thoughts'],
  }));
  const build = (start: number, end: number, contextLength = 8192) =>
    buildSummaryRequest({
      items: foldSummaries(nodes), nodes: nodes.slice(start, end + 1), prompt: 'Record {{char}} and {{user}}.',
      names: { char: 'Ava', user: 'Sam' }, sampler: { contextLength, maxTokens: 100 },
    });

  it('sends the prompt, earlier summaries and named messages, without hidden ones or thinking', () => {
    expect(build(2, 5)).toEqual([
      { role: 'system', content: 'Record Ava and Sam.' },
      {
        role: 'user',
        content: 'Earlier summaries:\n\nAva met Sam.\n\nMessages to summarize:\n\nAva: message 2\n\nKit: message 3\n\nSam: message 5',
      },
    ]);
  });

  it('leaves out the summary being replaced', () => {
    expect(build(0, 1)[1].content).toBe('Messages to summarize:\n\nAva: message 0\n\nSam: message 1');
  });

  it('refuses a range that is all hidden or does not fit', () => {
    expect(() => build(4, 4)).toThrow('hidden');
    expect(() => build(2, 7, 120)).toThrow('Too long for the context');
  });
});

describe('readSummaryReply', () => {
  it('returns the text and refuses a blank or cut-off one', () => {
    expect(readSummaryReply({ content: ' Done. ', reasoning: 'hm', finishReason: 'stop' })).toBe('Done.');
    expect(() => readSummaryReply({ content: ' ' })).toThrow('empty');
    expect(() => readSummaryReply({ content: '', reasoning: 'hm' })).toThrow('only returned thinking');
    expect(() => readSummaryReply({ content: 'Half', finishReason: 'length' })).toThrow('cut off');
  });
});

describe('suggestRange', () => {
  const suggest = (nodes: VaultChatNode[], interval: number, putOffAt?: string) =>
    suggestRange(foldSummaries(nodes), interval, putOffAt);

  it('appears at the interval and leaves out the newest four messages', () => {
    expect(suggest(chain(29), 30)).toBeNull();
    expect(suggest(chain(30), 30)).toEqual({ startId: 'n0', endId: 'n25', count: 26 });
  });

  it('counts from the last summary', () => {
    const nodes = (count: number) => summarize(chain(count), 0, 9, 'S');
    expect(suggest(nodes(39), 30)).toBeNull();
    expect(suggest(nodes(40), 30)).toMatchObject({ startId: 'n10', endId: 'n35' });
  });

  it('waits for another interval once put off, then covers everything', () => {
    expect(suggest(chain(30), 30, 'n29')).toBeNull();
    expect(suggest(chain(59), 30, 'n29')).toBeNull();
    expect(suggest(chain(60), 30, 'n29')).toMatchObject({ startId: 'n0', endId: 'n55' });
    expect(suggest(chain(30), 30, 'other-branch')).not.toBeNull();
  });

  it('does not count hidden messages', () => {
    const nodes = chain(31).map((node, index) => (index === 28 ? { ...node, hidden: true } : node));
    expect(suggest(nodes.slice(0, 30), 30)).toBeNull();
    expect(suggest(nodes, 30)).toMatchObject({ endId: 'n25' });
  });
});
