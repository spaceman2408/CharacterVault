// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Character } from '../../../src/db/characterTypes';

const { getCharacter, updateCharacter } = vi.hoisted(() => ({ getCharacter: vi.fn(), updateCharacter: vi.fn() }));
vi.mock('../../../src/db', () => ({ characterDb: { getCharacter } }));
vi.mock('../../../src/context', () => ({ useCharacterContext: () => ({ updateCharacter }) }));

import { CharacterNoteEditor } from '../../../src/components/settings/components/CharacterNoteEditor';

const card = (extensions: object) => ({ id: 'a', name: 'Lyz', data: { spec: {}, extensions } }) as unknown as Character;

beforeEach(() => {
  getCharacter.mockReset();
  updateCharacter.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

it("saves edits onto the card and keeps its other extension data", async () => {
  getCharacter.mockResolvedValue(card({ fav: true, depth_prompt: { prompt: 'old', depth: 2, role: 'user', extra: 1 } }));
  render(<CharacterNoteEditor characterId="a" onError={vi.fn()} />);
  const text = await screen.findByLabelText<HTMLTextAreaElement>("Character's note");
  expect(text.value).toBe('old');
  fireEvent.change(text, { target: { value: 'new' } });
  fireEvent.change(screen.getByLabelText("Character's note role"), { target: { value: '2' } });
  await waitFor(() => expect(updateCharacter).toHaveBeenCalledTimes(1), { timeout: 2000 });
  expect(updateCharacter).toHaveBeenCalledWith('a', {
    data: { extensions: { fav: true, depth_prompt: { prompt: 'new', depth: 2, role: 'assistant', extra: 1 } } },
  });
});

it('saves an unfinished edit when settings close, and writes nothing when untouched', async () => {
  getCharacter.mockResolvedValue(card({}));
  const first = render(<CharacterNoteEditor characterId="a" onError={vi.fn()} />);
  await screen.findByLabelText("Character's note");
  first.unmount();
  const second = render(<CharacterNoteEditor characterId="a" onError={vi.fn()} />);
  fireEvent.change(await screen.findByLabelText("Character's note"), { target: { value: 'hi' } });
  second.unmount();
  await waitFor(() => expect(updateCharacter).toHaveBeenCalledTimes(1), { timeout: 300 });
  expect(updateCharacter).toHaveBeenCalledWith('a', {
    data: { extensions: { depth_prompt: { prompt: 'hi', depth: 4, role: 'system' } } },
  });
});
