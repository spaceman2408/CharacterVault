import { afterEach, describe, expect, it, vi } from 'vitest';
import { characterDb } from '../../src/db';
import { chatService } from '../../src/services/chat';

afterEach(() => vi.restoreAllMocks());

describe('chatService.deleteChats', () => {
  it('removes every chosen chat and its messages in one transaction', async () => {
    const transaction = vi
      .spyOn(characterDb, 'transaction')
      .mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => Promise<void>)()) as never);
    const deleteNodes = vi.fn().mockResolvedValue(2);
    const anyOf = vi.fn().mockReturnValue({ delete: deleteNodes });
    vi.spyOn(characterDb.chatNodes, 'where').mockReturnValue({ anyOf } as never);
    const bulkDelete = vi.spyOn(characterDb.chats, 'bulkDelete').mockResolvedValue(undefined);

    await chatService.deleteChats(['a', 'b']);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(anyOf).toHaveBeenCalledWith(['a', 'b']);
    expect(deleteNodes).toHaveBeenCalled();
    expect(bulkDelete).toHaveBeenCalledWith(['a', 'b']);
  });

  it('does nothing when no chat is chosen', async () => {
    const transaction = vi.spyOn(characterDb, 'transaction');
    await chatService.deleteChats([]);
    expect(transaction).not.toHaveBeenCalled();
  });
});
