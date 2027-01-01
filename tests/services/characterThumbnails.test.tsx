// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let stored: unknown;
vi.mock('dexie-react-hooks', () => ({ useLiveQuery: () => stored }));
vi.mock('../../src/utils/thumbnail', () => ({ generatePortraitThumbnail: vi.fn() }));

const { generatePortraitThumbnail } = await import('../../src/utils/thumbnail');
const { characterDb } = await import('../../src/db/CharacterDatabase');
const { requestCharacterThumbnail } = await import('../../src/services/characterThumbnails');
const { useCharacterThumbnail } = await import('../../src/hooks/useCharacterThumbnail');

const made = vi.mocked(generatePortraitThumbnail);
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)));
const card = (id: string) => ({ id, imageData: `data:full-${id}`.repeat(20), thumbnailData: `small-${id}` });
let gone: string[] = [];
let put: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  stored = undefined;
  gone = [];
  made.mockReset().mockImplementation(async () => 'sharp');
  vi.spyOn(characterDb, 'transaction').mockImplementation((async (...args: unknown[]) => (args.at(-1) as () => unknown)()) as never);
  vi.spyOn(characterDb.characters, 'get').mockImplementation((async (id: string) => card(id)) as never);
  vi.spyOn(characterDb.characterListIndex, 'get').mockImplementation((async (id: string) => (gone.includes(id) ? undefined : { id })) as never);
  put = vi.spyOn(characterDb.thumbnails, 'put').mockResolvedValue('');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('makes one at a time, and skips cards that left the screen or were deleted', async () => {
  let running = 0;
  made.mockImplementation(async () => {
    expect(++running).toBe(1);
    await new Promise((resolve) => setTimeout(resolve));
    running--;
    return 'sharp';
  });
  gone = ['deleted'];
  requestCharacterThumbnail('a');
  const cancel = requestCharacterThumbnail('left');
  requestCharacterThumbnail('deleted');
  requestCharacterThumbnail('b');
  cancel();
  await vi.waitFor(() => expect(put).toHaveBeenCalledWith(expect.anything(), 'character:b'));
  expect(put.mock.calls).toEqual([
    [{ image: 'sharp', source: 'small-a' }, 'character:a'],
    [{ image: 'sharp', source: 'small-b' }, 'character:b'],
  ]);
});

it('carries on after a picture that cannot be resized', async () => {
  made.mockRejectedValueOnce(new Error('broken'));
  requestCharacterThumbnail('a');
  requestCharacterThumbnail('b');
  await vi.waitFor(() => expect(put).toHaveBeenCalledWith(expect.anything(), 'character:b'));
  expect(put).toHaveBeenCalledOnce();
});

it('never shows a sharp picture made for another image, and makes a new one', async () => {
  stored = { image: 'old sharp', source: 'small-old' };
  const { result, rerender } = renderHook(() => useCharacterThumbnail(card('a')));
  expect(result.current).toBe('small-a');
  await vi.waitFor(() => expect(put).toHaveBeenCalledOnce());

  stored = { image: 'sharp', source: 'small-a' };
  rerender();
  expect(result.current).toBe('sharp');
  await settle();
  expect(put).toHaveBeenCalledOnce();
});

it('shows nothing once the image is removed', async () => {
  stored = { image: 'old sharp', source: 'small-old' };
  const { result } = renderHook(() => useCharacterThumbnail({ id: 'a', thumbnailData: '' }));
  expect(result.current).toBe('');
  await settle();
  expect(made).not.toHaveBeenCalled();
});
