// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PersonaEditor } from '../../../src/components/personas/PersonaEditor';
import { discardPersonaDraft, findPersonaDraft, isAgentBusy, isAgentWorking, releasePersonaDraft } from '../../../src/agent';
import { readPersonaFile } from '../../../src/services/chat/personaVault';
import { characterDb } from '../../../src/db';
import type { PersonaEntry, PersonaLibrary } from '../../../src/db/characterTypes';

vi.mock('../../../src/utils/ephemeralToast', () => ({ showEphemeralToast: vi.fn() }));
vi.mock('../../../src/agent', async (original) => ({
  ...await original<typeof import('../../../src/agent')>(),
  PersonaAgentChat: () => null,
  isAgentBusy: vi.fn(() => false),
  isAgentWorking: vi.fn(() => false),
  discardPersonaDraft: vi.fn(async () => undefined),
}));

beforeEach(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) { this.open = true; },
    close(this: HTMLDialogElement) { this.open = false; },
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const link = { profile: 'default', key: 'pilot.png', digest: 'abc', metadata: { title: 'Pilot' } };
const library: PersonaLibrary = {
  version: 1, activeId: 'a',
  items: [
    { id: 'a', name: 'Sam', description: '{{user}} is a pilot.', link, avatar: 'data:image/png;base64,AAAA' },
    { id: 'b', name: 'Alex', description: 'Astronaut' },
  ],
};

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('leaving while the agent works', () => {
  const fresh = { id: 'new', name: '', description: '' };
  const working = () => {
    vi.mocked(isAgentBusy).mockReturnValue(true);
    vi.mocked(isAgentWorking).mockReturnValue(true);
  };
  const open = (props: Partial<Parameters<typeof PersonaEditor>[0]> = {}) => {
    const onClose = vi.fn();
    const view = render(<PersonaEditor initial={fresh} library={library} isNew onSave={vi.fn(async (entry: PersonaEntry) => entry)} onClose={onClose} {...props} />);
    return { onClose, view };
  };
  const type = (value: string) => fireEvent.change(screen.getByLabelText('Name'), { target: { value } });
  afterEach(() => {
    vi.mocked(isAgentBusy).mockReturnValue(false);
    vi.mocked(isAgentWorking).mockReturnValue(false);
    releasePersonaDraft('new');
  });

  it('keeps a new persona with what you typed, however you leave', async () => {
    working();
    const { onClose, view } = open();
    type('Nova');
    fireEvent.click(screen.getByLabelText('Use in all chats'));
    click('Cancel');
    expect(onClose).toHaveBeenCalledOnce();
    view.unmount();
    expect(await findPersonaDraft('new')).toEqual({ entry: { ...fresh, name: 'Nova' }, makeActive: true });
  });

  it('asks before it drops a kept draft, then leaves nothing', () => {
    const { onClose, view } = open({ kept: { makeActive: true } });
    click('Cancel');
    expect(onClose).not.toHaveBeenCalled();
    click('Discard');
    expect(discardPersonaDraft).toHaveBeenCalledWith('new');
    view.unmount();
  });

  it('can keep an unsaved new persona as a draft', async () => {
    const { onClose, view } = open();
    type('Nova');
    click('Cancel');
    click('Keep draft');
    expect(onClose).toHaveBeenCalledOnce();
    view.unmount();
    expect(await findPersonaDraft('new')).toEqual({ entry: { ...fresh, name: 'Nova' }, makeActive: false });
  });

  it('forgets the kept draft once it is created', async () => {
    working();
    open().view.unmount();
    expect(await findPersonaDraft('new')).toBeTruthy();
    const { view } = open({ initial: { ...fresh, name: 'Nova' }, kept: { makeActive: false } });
    click('Create persona');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'));
    view.rerender(<PersonaEditor initial={fresh} library={library} isNew={false} onSave={vi.fn()} onClose={vi.fn()} />);
    view.unmount();
    vi.spyOn(characterDb.agentReviews, 'where').mockReturnValue({ between: () => ({ toArray: async () => [] }) } as never);
    expect(await findPersonaDraft('new')).toBeUndefined();
  });

  it('leaves a saved persona at once, and only asks about your own typing', () => {
    working();
    const { onClose } = open({ initial: library.items[1], isNew: false });
    click('Close');
    expect(onClose).toHaveBeenCalledOnce();
    type('Alexis');
    click('Cancel');
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.getByRole('alert').textContent).toContain('Discard unsaved changes?');
  });
});

describe('PersonaEditor', () => {
  it('updates the estimated description token count while typing', () => {
    render(<PersonaEditor initial={library.items[1]} library={library} isNew={false} onSave={vi.fn()} onClose={vi.fn()} />);
    const count = screen.getByTitle('Estimated description tokens');
    expect(count.textContent).not.toContain('~0 tokens');
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: '' } });
    expect(count.textContent).toBe('~0 tokens');
  });

  it('copies selected fields once, resolves the preview and keeps identity and links separate', () => {
    const onSave = vi.fn(async (entry: PersonaEntry) => entry);
    render(<PersonaEditor initial={library.items[1]} library={library} isNew={false} onSave={onSave} onClose={vi.fn()} />);
    click('Inherit from another persona');
    click('Choose a source persona');
    click(/pilot.png/);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Portrait' }));
    click('Copy selected fields');
    expect(onSave).not.toHaveBeenCalled();
    click('Preview');
    expect(screen.getByRole('region').textContent).toBe('Alex is a pilot.');
    fireEvent.click(screen.getByLabelText('Use in all chats'));
    click('Save changes');
    expect(onSave).toHaveBeenCalledWith({
      ...library.items[1], description: library.items[0].description, avatar: library.items[0].avatar,
    }, true);
  });

  it('loads a portrait, exports and reads back the portable fields without reusing the link or ID', async () => {
    vi.stubGlobal('Image', class { decode() { return Promise.resolve(); } });
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:download');
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<PersonaEditor initial={library.items[0]} library={library} isNew={false} onSave={vi.fn()} onClose={vi.fn()} />);
    click('Remove portrait');
    fireEvent.change(screen.getByLabelText('Choose portrait file'), {
      target: { files: [new File(['ABC'], 'new.png', { type: 'image/png' })] },
    });
    await screen.findByRole('img');
    click('Export persona as JSON');
    const [blob] = createObjectURL.mock.calls[0];
    const text = await new Promise<string>(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blob);
    });
    const persona = JSON.parse(text).persona;
    expect(persona).toEqual({ name: 'Sam', description: library.items[0].description, avatar: 'data:image/png;base64,QUJD' });
    const result = await readPersonaFile(Object.assign(new File([text], 'test.json'), { text: async () => text }));
    expect(result).toMatchObject(persona);
    expect(result.id).not.toBe('a');
    expect(result.link).toBeUndefined();
  });

  it('does not discard failed saves and requires explicit discard after editing', async () => {
    const close = vi.fn();
    const save = vi.fn().mockRejectedValue(new Error('Changed elsewhere'));
    render(<PersonaEditor initial={library.items[1]} library={library} isNew onSave={save} onClose={close} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Pilot' } });
    click('Create persona');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Changed elsewhere'));
    expect(screen.getByDisplayValue('Pilot')).toBeTruthy();
    click('Cancel');
    expect(close).not.toHaveBeenCalled();
    click('Discard');
    expect(close).toHaveBeenCalledOnce();
  });

  it('saves and updates SillyTavern only when offered, keeping errors in the editor', async () => {
    const onSave = vi.fn(async (entry: PersonaEntry) => entry);
    const toTavern = vi.fn().mockRejectedValue(new Error('Connect to the linked profile first.'));
    const { rerender } = render(<PersonaEditor initial={library.items[0]} library={library} isNew={false} onSave={onSave} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Save & update SillyTavern' })).toBeNull();
    rerender(<PersonaEditor initial={library.items[0]} library={library} isNew={false} onSave={onSave} onSaveToTavern={toTavern} onClose={vi.fn()} />);
    const saves = screen.getAllByRole<HTMLButtonElement>('button', { name: /^Save/ });
    expect(saves.map(button => button.disabled)).toEqual([true, true]);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sammy' } });
    expect(saves.map(button => button.disabled)).toEqual([false, false]);
    click('Save & update SillyTavern');
    expect(toTavern).toHaveBeenCalledWith({ ...library.items[0], name: 'Sammy' }, true);
    expect((await screen.findByRole('alert')).textContent).toBe('Connect to the linked profile first.');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('stays open after saving, continuing from the stored entry', async () => {
    const close = vi.fn();
    const relinked = { ...link, digest: 'def' };
    const onSave = vi.fn(async (entry: PersonaEntry) => entry);
    const toTavern = vi.fn(async (entry: PersonaEntry) => ({ ...entry, link: relinked }));
    render(<PersonaEditor initial={library.items[0]} library={library} isNew={false} onSave={onSave} onSaveToTavern={toTavern} onClose={close} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sammy' } });
    click('Save & update SillyTavern');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved and updated in SillyTavern'));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save changes' }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Samuel' } });
    expect(screen.getByRole('status').textContent).toBe('Unsaved changes');
    click('Save changes');
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved'));
    expect(onSave).toHaveBeenCalledWith({ ...library.items[0], name: 'Samuel', link: relinked }, true);
    expect(close).not.toHaveBeenCalled();
    click('Close');
    expect(close).toHaveBeenCalledOnce();
  });

  it('copies the full source portrait, not the thumbnail shown in the picker', async () => {
    const onSave = vi.fn(async (entry: PersonaEntry) => entry);
    const loadPortrait = vi.fn(async () => 'data:image/png;base64,FULL');
    render(<PersonaEditor initial={library.items[1]} library={library} isNew={false} onSave={onSave} loadPortrait={loadPortrait} onClose={vi.fn()} />);
    click('Inherit from another persona');
    click('Choose a source persona');
    click(/pilot.png/);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Portrait' }));
    click('Copy selected fields');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Copy selected fields' })).toBeNull());
    expect(loadPortrait).toHaveBeenCalledWith('a');
    click('Save changes');
    expect(onSave.mock.calls[0][0].avatar).toBe('data:image/png;base64,FULL');
  });
});
