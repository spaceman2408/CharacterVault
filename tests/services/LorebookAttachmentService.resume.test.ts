// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterBook, VaultLorebook } from '../../src/db/characterTypes';

const db = vi.hoisted(() => ({
  getCharacter: vi.fn(),
  getLorebook: vi.fn(),
  updateLorebook: vi.fn(),
  getCharacterIdsLinkedToLorebook: vi.fn(),
  updateCharacterEmbeddedBook: vi.fn(),
  getCharacterLorebookAttachments: vi.fn(),
}));

// The service builds each write from the stored row; the fakes record what it built.
vi.mock('../../src/db/CharacterDatabase', () => ({
  characterDb: {
    ...db,
    updateLorebook: async (id: string, build: (stored: unknown) => unknown) =>
      db.updateLorebook(id, build(await db.getLorebook(id))),
    updateCharacterEmbeddedBook: async (id: string, build: (stored: unknown) => unknown) => {
      const stored = { id, updatedAt: '', data: { spec: {} } };
      return (await db.updateCharacterEmbeddedBook(id, build(stored))) ? stored : null;
    },
  },
}));

import { lorebookAttachmentService } from '../../src/services/LorebookAttachmentService';
import {
  clearVaultSyncPending,
  markCardSyncPending,
  markVaultSyncPending,
  pendingCardSyncs,
  pendingVaultSyncIds,
} from '../../src/utils/pendingLinkedSync';

function book(content: string): CharacterBook {
  return {
    name: 'Bible',
    description: '',
    entries: [{ id: 0, keys: ['alpha'], content, enabled: true, insertion_order: 100, extensions: {} }],
    extensions: {},
  };
}

function vault(content: string): VaultLorebook {
  return {
    id: 'vault-1',
    name: 'Bible',
    description: '',
    tags: [],
    version: 1,
    createdAt: '2020-01-01T00:00:00.000Z',
    updatedAt: '2020-01-01T00:00:00.000Z',
    book: book(content),
  };
}

describe('pending linked sync marks', () => {
  beforeEach(() => localStorage.clear());

  it('records each vault id once and removes the key when empty', () => {
    markVaultSyncPending('a');
    markVaultSyncPending('a');
    markVaultSyncPending('b');
    expect(pendingVaultSyncIds()).toEqual(['a', 'b']);

    clearVaultSyncPending('a');
    clearVaultSyncPending('b');
    expect(localStorage.getItem('charactervault.pendingVaultSync')).toBeNull();
  });

  it('treats unreadable storage as nothing pending', () => {
    localStorage.setItem('charactervault.pendingVaultSync', '{not json');
    localStorage.setItem('charactervault.pendingCardSync', '[1]');
    expect(pendingVaultSyncIds()).toEqual([]);
    expect(pendingCardSyncs()).toEqual({});
  });
});

describe('resumeInterruptedSyncs', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    db.getCharacterIdsLinkedToLorebook.mockResolvedValue(['char-1', 'char-2']);
    db.updateCharacterEmbeddedBook.mockResolvedValue(true);
    db.getCharacterLorebookAttachments.mockResolvedValue({ characterId: 'char-1', lorebookIds: ['vault-1'] });
  });

  it('copies a vault book to its linked cards and clears the mark', async () => {
    db.getLorebook.mockResolvedValue(vault('edited in vault'));
    markVaultSyncPending('vault-1');

    await lorebookAttachmentService.resumeInterruptedSyncs();

    expect(db.updateCharacterEmbeddedBook).toHaveBeenCalledTimes(2);
    expect(db.updateCharacterEmbeddedBook.mock.calls[0][1].entries[0].content).toBe('edited in vault');
    expect(pendingVaultSyncIds()).toEqual([]);
  });

  it('pushes a card edit to the vault when the card matched it before', async () => {
    db.getCharacter.mockResolvedValue({ id: 'char-1', data: { characterBook: book('edited on card') } });
    db.getLorebook.mockResolvedValue(vault('shared'));
    db.updateLorebook.mockImplementation(async (_id: string, input: { book: CharacterBook }) => ({
      ...vault(''),
      book: input.book,
    }));
    markCardSyncPending('char-1', book('shared'));

    await lorebookAttachmentService.resumeInterruptedSyncs();

    expect(db.updateLorebook).toHaveBeenCalledTimes(1);
    expect(db.updateLorebook.mock.calls[0][1].book.entries[0].content).toBe('edited on card');
    expect(db.updateCharacterEmbeddedBook).toHaveBeenCalledWith('char-2', expect.anything());
    expect(pendingCardSyncs()).toEqual({});
  });

  it('leaves the vault alone when the card had its own entries', async () => {
    db.getCharacter.mockResolvedValue({ id: 'char-1', data: { characterBook: book('edited on card') } });
    db.getLorebook.mockResolvedValue(vault('different vault content'));
    markCardSyncPending('char-1', book('card only'));

    await lorebookAttachmentService.resumeInterruptedSyncs();

    expect(db.updateLorebook).not.toHaveBeenCalled();
    expect(pendingCardSyncs()).toEqual({});
  });

  it('keeps the mark when the sync fails so the next load retries', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    db.getLorebook.mockRejectedValue(new Error('db closed'));
    markVaultSyncPending('vault-1');

    await lorebookAttachmentService.resumeInterruptedSyncs();

    expect(pendingVaultSyncIds()).toEqual(['vault-1']);
    errorSpy.mockRestore();
  });
});
