// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PersonaVaultView } from '../../../src/components/vault/PersonaVaultView';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function fixture() {
  return {
    library: {
      version: 1 as const,
      activeId: 'a',
      items: [
        { id: 'a', name: 'Sam', description: 'Sailor' },
        {
          id: 'b', name: 'Sam', description: 'Pilot', title: 'Aviator',
          link: { profile: 'local', key: 'fly.png', digest: 'abc', metadata: { title: 'Aviator' } },
        },
        { id: 'c', name: 'Alex', description: 'Engineer' },
      ],
    },
    thumbnails: new Map<string, string | undefined>(),
    loading: false,
    connected: true,
    dialogs: null,
    create: vi.fn(), edit: vi.fn(), duplicate: vi.fn(), remove: vi.fn(),
    activate: vi.fn(), transfer: vi.fn(), openImport: vi.fn(),
  };
}

it('keeps the active identity visible while searching same-name personas by filename, title and description', () => {
  const vault = fixture();
  const { rerender } = render(<PersonaVaultView vault={vault} searchQuery="fly.png" />);
  for (const searchQuery of ['fly.png', 'aviator', 'PILOT']) {
    rerender(<PersonaVaultView vault={vault} searchQuery={searchQuery} />);
    expect(screen.getByRole('button', { name: 'Edit Sam, active in all chats' })).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('Pilot')).toBeTruthy();
  }
  fireEvent.click(screen.getByRole('button', { name: 'Use Sam in all chats' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit Sam (Aviator)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Send Sam to SillyTavern' }));
  fireEvent.click(screen.getByRole('button', { name: 'Import from SillyTavern' }));
  expect(vault.activate).toHaveBeenCalledWith('b');
  expect(vault.edit).toHaveBeenCalledWith('b');
  expect(vault.transfer).toHaveBeenCalledWith('b');
  expect(vault.openImport).toHaveBeenCalledOnce();
});

it('sorts linked personas first and retains actions in list view', () => {
  const vault = fixture();
  render(<PersonaVaultView vault={vault} searchQuery="" />);
  expect(screen.getAllByRole('article')[0].getAttribute('aria-label')).toBe('Alex');
  fireEvent.click(screen.getByRole('button', { name: 'Linked' }));
  fireEvent.click(screen.getByRole('button', { name: 'Show personas as a list' }));
  const first = within(screen.getAllByRole('article')[0]);
  expect(first.getByText('Aviator')).toBeTruthy();
  fireEvent.click(first.getByRole('button', { name: 'Duplicate Sam' }));
  fireEvent.click(first.getByRole('button', { name: 'Delete Sam' }));
  expect(vault.duplicate).toHaveBeenCalledWith('b');
  expect(vault.remove).toHaveBeenCalledWith('b');
});

it('sorts recently opened personas first, then the never opened ones by name, and remembers it', () => {
  const vault = fixture();
  vault.library.items = [
    { id: 'a', name: 'Zoe', description: '' },
    { id: 'b', name: 'Old', description: '', lastOpenedAt: '2026-01-01T00:00:00.000Z' },
    { id: 'c', name: 'Bea', description: '' },
    { id: 'd', name: 'New', description: '', lastOpenedAt: '2026-02-01T00:00:00.000Z' },
  ] as typeof vault.library.items;
  const names = () => screen.getAllByRole('article').map(item => item.getAttribute('aria-label'));
  const { unmount } = render(<PersonaVaultView vault={vault} searchQuery="" />);
  fireEvent.click(screen.getByRole('button', { name: 'Recent' }));
  expect(names()).toEqual(['New', 'Old', 'Bea', 'Zoe']);
  unmount();
  render(<PersonaVaultView vault={vault} searchQuery="" />);
  expect(names()).toEqual(['New', 'Old', 'Bea', 'Zoe']);
});

it('remembers the list layout', () => {
  const layout = () => screen.getByRole('button', { name: 'Show personas as a list' });
  const { unmount } = render(<PersonaVaultView vault={fixture()} searchQuery="" />);
  expect(layout().getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(layout());
  unmount();
  render(<PersonaVaultView vault={fixture()} searchQuery="" />);
  expect(layout().getAttribute('aria-pressed')).toBe('true');
});

it('shows the avatar filename only for untitled linked personas that share a name', () => {
  const vault = fixture();
  const link = (key: string) => ({ profile: 'local', key, digest: key, metadata: {} });
  vault.library.items = [
    { id: 'a', name: 'Andy', description: 'One', link: link('1-Andy.png') },
    { id: 'b', name: 'Andy', description: 'Two', link: link('2-Andy.png') },
    { id: 'c', name: 'Alex', description: 'Three', link: link('alex.png') },
  ] as typeof vault.library.items;
  render(<PersonaVaultView vault={vault} searchQuery="" />);
  expect(screen.getByText('1-Andy.png')).toBeTruthy();
  expect(screen.getByText('2-Andy.png')).toBeTruthy();
  expect(screen.queryByText('alex.png')).toBeNull();
  expect(screen.getByText('Linked to SillyTavern')).toBeTruthy();
});

it('shows the stored thumbnail instead of the full portrait', () => {
  const vault = fixture();
  vault.thumbnails = new Map([['c', 'data:image/webp;base64,THUMB']]);
  vault.library.items = [{ id: 'c', name: 'Alex', description: 'Engineer', avatar: 'data:image/png;base64,FULL' }] as unknown as typeof vault.library.items;
  vault.library.activeId = 'c';
  const { container } = render(<PersonaVaultView vault={vault} searchQuery="" />);
  const sources = [...container.querySelectorAll('img')].map(img => img.getAttribute('src'));
  expect(sources).toContain('data:image/webp;base64,THUMB');
  expect(sources).not.toContain('data:image/png;base64,FULL');
});
