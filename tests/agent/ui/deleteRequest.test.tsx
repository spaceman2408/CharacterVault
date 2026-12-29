// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ exists: true, chats: 3, warning: '', working: false, remove: vi.fn(), toast: vi.fn() }));

vi.mock('dexie-react-hooks', async () => {
  const { useEffect, useState } = await import('react');
  return {
    useLiveQuery: (query: () => Promise<unknown>) => {
      const [value, setValue] = useState<unknown>();
      // eslint-disable-next-line react-hooks/exhaustive-deps
      useEffect(() => { void query().then(setValue); }, []);
      return value;
    },
  };
});
vi.mock('../../../src/agent/hosts/vault/source', () => ({ vaultItemExists: async () => state.exists }));
vi.mock('../../../src/db/CharacterDatabase', () => ({
  characterDb: {
    characterListIndex: { get: async () => (state.exists ? { name: 'Maren' } : undefined) },
    chats: { where: () => ({ equals: () => ({ count: async () => state.chats }) }) },
  },
}));
vi.mock('../../../src/hooks/useDeleteVaultItem', () => ({ useDeleteVaultItem: () => state.remove, personaDeleteMessage: () => '' }));
vi.mock('../../../src/services/chat/personaVault', () => ({ readPersonaVault: vi.fn() }));
vi.mock('../../../src/utils/ephemeralToast', () => ({ showEphemeralToast: state.toast }));
vi.mock('../../../src/agent/ui/useAgentWorking', () => ({ useAgentDeleteNote: () => ({ warning: state.warning, working: state.working }) }));

import { DeleteItemDialog } from '../../../src/agent/ui/DeleteItemDialog';
import { ToolEventList } from '../../../src/agent/ui/ToolEventList';
import type { AgentToolEvent, VaultItemTarget } from '../../../src/agent/ui/types';

const target: VaultItemTarget = { type: 'item', itemType: 'character', id: 'c1' };
const event: AgentToolEvent = {
  toolName: 'delete_item', ok: true, message: 'Asked to delete “Maren” (character)\nid c1\nNot deleted yet: the user has to press Delete in the chat.', target,
};

beforeEach(() => {
  Object.assign(state, { exists: true, chats: 3, warning: '', working: false });
  state.remove.mockReset().mockResolvedValue(undefined);
  state.toast.mockReset();
});
afterEach(cleanup);

describe('a delete the agent asked for', () => {
  it('has a button that asks, even when the run was lost', async () => {
    const onDelete = vi.fn();
    render(<ToolEventList events={[event]} lost onDeleteItem={onDelete} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete “Maren” (character)' }));
    expect(onDelete).toHaveBeenCalledWith(target);
    expect(state.remove).not.toHaveBeenCalled();
    expect(screen.queryByTitle('Not saved')).toBeNull();
  });

  it('has no button while the run is going, or once the item is gone', async () => {
    render(<ToolEventList events={[event]} />);
    await waitFor(() => screen.getByText('Asked to delete “Maren” (character)'));
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    state.exists = false;
    render(<ToolEventList events={[event]} onDeleteItem={vi.fn()} />);
    await screen.findByText('Deleted “Maren” (character)');
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('the confirm', () => {
  it('says what goes too, and deletes only on Delete', async () => {
    const onClose = vi.fn();
    state.warning = 'Vega is still working on it and will stop.';
    state.working = true;
    render(<DeleteItemDialog target={target} onClose={onClose} />);
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete character “Maren”?' });
    expect(dialog.textContent).toContain('Its snapshots and 3 chats are deleted too. This can\'t be undone.');
    expect(dialog.textContent).toContain(state.warning);
    fireEvent.click(screen.getByText('Cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(state.remove).not.toHaveBeenCalled();
    const confirm = screen.getByText('Stop and delete');
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2));
    expect(state.remove).toHaveBeenCalledOnce();
    expect(state.remove).toHaveBeenCalledWith('character', 'c1');
  });

  it('says so when the delete fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    state.remove.mockRejectedValue(new Error('Disk full'));
    render(<DeleteItemDialog target={target} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByText('Delete'));
    await waitFor(() => expect(state.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Couldn\'t delete “Maren”', message: 'Disk full' })));
  });
});
