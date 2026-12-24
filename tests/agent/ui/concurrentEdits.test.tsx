// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVaultEdits } from '../../../src/agent/hosts/vault/edits';
import type { CharacterHostPersist } from '../../../src/agent/hosts/character/createHost';
import { characterItem } from '../../../src/agent/items/character';
import { lorebookItem } from '../../../src/agent/items/lorebook';
import type { AgentItem } from '../../../src/agent/items/types';
import { useAgentSession } from '../../../src/agent/ui/useAgentSession';
import { createEmptyCharacterBook, DEFAULT_SETTINGS, type CharacterBook, type CharacterSpec } from '../../../src/db/characterTypes';
import { AIService } from '../../../src/services/AIService';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const shared = {
  id: '',
  getCustomContext: async () => null,
  customContextChars: 0,
  flushDraft: () => undefined,
  takeSnapshot: async () => undefined,
};

/** The session a chat runs, with what it would do with a review caught in `stage`. */
function useItemSession<P>(item: AgentItem<P>, stage: (pending: P) => void) {
  const session = useAgentSession({
    aiConfig: { ...DEFAULT_SETTINGS.ai, baseUrl: 'http://concurrent.test/v1', modelId: 'mock', enableStreaming: false },
    samplerSettings: DEFAULT_SETTINGS.sampler,
    promptSettings: DEFAULT_SETTINGS.prompts,
    flushDraft: item.flushDraft,
    lookupToolNames: item.lookupTools,
    chatOwnerType: item.type,
    chatOwnerId: item.id,
    createHost: () => item.createHost({
      skills: [], shouldReview: () => false, stage, noteRenumbered: session.noteRenumberedEntries, vaultEdits: createVaultEdits(),
    }),
  });
  return session;
}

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
    const { result } = renderHook(() => useItemSession(characterItem({
      ...shared,
      spec,
      book,
      persist: async (build) => { written.push(build({ spec, book })); return true; },
    }), onPendingReview));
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

  it('compares with a snapshot you rolled back to', async () => {
    const rolledBack = await runCard({ description: 'From the snapshot.', scenario: 'Old plot.' });
    expect(rolledBack.written).toEqual([{}]);
    expect(rolledBack.onPendingReview).toHaveBeenCalledOnce();
  });

  const entry = { id: 1, comment: 'Harbor', keys: ['harbor'], content: 'Original.', enabled: true, extensions: {} };

  async function runBook(tool: string, args: object, userEdit: (book: CharacterBook) => CharacterBook, gone = false) {
    let book: CharacterBook = { ...createEmptyCharacterBook('World'), entries: [entry] };
    const written: (CharacterBook | null)[] = [];
    const onPendingReview = vi.fn();
    mockRun(tool, args, () => { book = userEdit(book); });
    const { result } = renderHook(() => useItemSession(lorebookItem({
      ...shared,
      book,
      getBook: () => book,
      setBook: async (build) => {
        if (gone) return false;
        written.push(build(book));
        return true;
      },
    }), onPendingReview));
    await act(() => result.current.handleAsk('Go'));
    return { written, onPendingReview, error: result.current.error };
  }

  it.each([
    ['you deleted the entry it edited', 'update_entry', { id: '1', content: 'Agent text.' }, (book: CharacterBook) => ({ ...book, entries: [] })],
    ['it deleted the entry you edited', 'delete_entry', { id: '1' }, (book: CharacterBook) => ({ ...book, entries: [{ ...entry, content: 'Mine.' }] })],
    ['the whole lorebook was replaced', 'update_entry', { id: '1', content: 'Agent text.' }, () => ({ ...createEmptyCharacterBook('New'), entries: [{ ...entry, content: 'From SillyTavern.' }] })],
  ])('waits for review when %s', async (_, tool, args, userEdit) => {
    const { written, onPendingReview } = await runBook(tool, args, userEdit);
    expect(written).toEqual([null]);
    expect(onPendingReview).toHaveBeenCalledOnce();
  });

  it('waits for review when you deleted the greeting it edited', async () => {
    let spec = { name: 'Aria', description: '', scenario: '', first_mes: 'Hi', alternate_greetings: ['One', 'Two'] } as unknown as CharacterSpec;
    const written: CharacterHostPersist[] = [];
    const onPendingReview = vi.fn();
    mockRun('update_greeting', { index: 2, content: 'Agent text.' }, () => { spec = { ...spec, alternate_greetings: ['One'] }; });
    const { result } = renderHook(() => useItemSession(characterItem({
      ...shared,
      spec,
      book: createEmptyCharacterBook('World'),
      persist: async (build) => { written.push(build({ spec, book: createEmptyCharacterBook('World') })); return true; },
    }), onPendingReview));
    await act(() => result.current.handleAsk('Rewrite the greeting'));
    expect(written).toEqual([{}]);
    expect(onPendingReview).toHaveBeenCalledOnce();
  });

  it('says so when the item was deleted in another tab', async () => {
    const { written, onPendingReview, error } = await runBook('update_entry', { id: '1', content: 'Agent text.' }, (book) => book, true);
    expect(written).toEqual([]);
    expect(onPendingReview).not.toHaveBeenCalled();
    expect(error).toContain('was deleted');
    expect(document.body.textContent).toContain('Nothing was saved');
  });

  it('opens a review when the user edited the same lorebook entry text', async () => {
    const entry = { id: 1, comment: 'Harbor', keys: ['harbor'], content: 'Original.', enabled: true, extensions: {} };
    let book: CharacterBook = { ...createEmptyCharacterBook('World'), entries: [entry] };
    const written: (CharacterBook | null)[] = [];
    const onPendingReview = vi.fn();
    mockRun('update_entry', { id: '1', content: 'Agent text.' }, () => {
      book = { ...book, entries: [{ ...entry, content: 'Mine.' }] };
    });
    const { result } = renderHook(() => useItemSession(lorebookItem({
      ...shared,
      book,
      getBook: () => book,
      setBook: async (build) => { written.push(build(book)); return true; },
    }), onPendingReview));
    await act(() => result.current.handleAsk('Rewrite Harbor'));
    expect(written).toEqual([null]);
    expect(onPendingReview).toHaveBeenCalledOnce();
  });
});
