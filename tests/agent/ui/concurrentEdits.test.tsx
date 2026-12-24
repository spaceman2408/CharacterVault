// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CharacterHostPersist } from '../../../src/agent/hosts/character/createHost';
import { useCharacterAgent } from '../../../src/agent/ui/useCharacterAgent';
import { useLorebookAgent } from '../../../src/agent/ui/useLorebookAgent';
import { createEmptyCharacterBook, DEFAULT_SETTINGS, type CharacterBook, type CharacterSpec } from '../../../src/db/characterTypes';
import { AIService } from '../../../src/services/AIService';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const shared = {
  aiConfig: { ...DEFAULT_SETTINGS.ai, baseUrl: 'http://concurrent.test/v1', modelId: 'mock', enableStreaming: false },
  samplerSettings: DEFAULT_SETTINGS.sampler,
  promptSettings: DEFAULT_SETTINGS.prompts,
  getCustomContext: async () => null,
  flushDraft: () => undefined,
  takeSnapshot: async () => undefined,
  chatOwnerId: '',
};

/** The model makes one tool call, the user edits while it works, then it finishes. */
function mockRun(name: string, args: object, userEdits: () => void) {
  vi.spyOn(AIService.prototype, 'chat')
    .mockResolvedValueOnce({
      content: '',
      toolCalls: [{ id: 'call1', name, arguments: JSON.stringify(args) }],
    } as never)
    .mockImplementationOnce(async () => {
      userEdits();
      return { content: 'Done.' } as never;
    });
}

describe('saving a run with review off', () => {
  async function runCard(userEdit: Partial<CharacterSpec>) {
    const book = createEmptyCharacterBook('World');
    let spec = { name: 'Aria', description: 'Original.', scenario: '', alternate_greetings: [] } as unknown as CharacterSpec;
    const written: CharacterHostPersist[] = [];
    const onPendingReview = vi.fn();
    mockRun('update_field', { id: 'description', content: 'Agent text.' }, () => { spec = { ...spec, ...userEdit }; });
    const { result } = renderHook(() => useCharacterAgent({
      ...shared,
      chatOwnerType: 'character',
      getSpec: () => spec,
      getBook: () => book,
      persist: async (build) => { written.push(build({ spec, book })); },
      onPendingReview,
    }));
    await act(() => result.current.handleAsk('Rewrite the description'));
    return { written, onPendingReview };
  }

  it('saves straight away when the user edited something else', async () => {
    const { written, onPendingReview } = await runCard({ scenario: 'Mine.' });
    expect(written).toMatchObject([{ spec: { description: 'Agent text.', scenario: 'Mine.' } }]);
    expect(onPendingReview).not.toHaveBeenCalled();
  });

  it('writes nothing and opens a review when the user edited the same field', async () => {
    const { written, onPendingReview } = await runCard({ description: 'Mine.' });
    expect(written).toEqual([{}]);
    expect(onPendingReview).toHaveBeenCalledWith(expect.objectContaining({
      originalSpec: expect.objectContaining({ description: 'Original.' }),
      proposedSpec: expect.objectContaining({ description: 'Agent text.' }),
    }));
  });

  it('opens a review when the user edited the same lorebook entry text', async () => {
    const entry = { id: 1, comment: 'Harbor', keys: ['harbor'], content: 'Original.', enabled: true, extensions: {} };
    let book: CharacterBook = { ...createEmptyCharacterBook('World'), entries: [entry] };
    const written: (CharacterBook | null)[] = [];
    const onPendingReview = vi.fn();
    mockRun('update_entry', { id: '1', content: 'Agent text.' }, () => {
      book = { ...book, entries: [{ ...entry, content: 'Mine.' }] };
    });
    const { result } = renderHook(() => useLorebookAgent({
      ...shared,
      chatOwnerType: 'lorebook',
      getBook: () => book,
      setBook: async (build) => { written.push(build(book)); },
      onPendingReview,
    }));
    await act(() => result.current.handleAsk('Rewrite Harbor'));
    expect(written).toEqual([null]);
    expect(onPendingReview).toHaveBeenCalledOnce();
  });
});
