// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LorebookEditor } from '../../../src/components/editor/lorebook/LorebookEditor';
import { createBlankLorebookEntry } from '../../../src/components/editor/lorebook/utils';
import type { AIConfig, CharacterBook, PromptSettings, SamplerSettings } from '../../../src/db/characterTypes';

const typed = vi.hoisted(() => ({ pending: null as string | null }));

// Like the real editor: text still waiting for its save is saved when the entry closes.
vi.mock('../../../src/hooks', async () => {
  const react = await import('react');
  return {
    useAIEditor: ({ onPersistChange }: { onPersistChange: (value: string) => void }) => {
      const persist = react.useRef(onPersistChange);
      persist.current = onPersistChange;
      react.useEffect(() => () => {
        if (typed.pending !== null) persist.current(typed.pending);
      }, []);
      return { editorRef: react.useRef(null), payloadPreviewModal: null, flushPendingPersist: () => undefined };
    },
  };
});

Element.prototype.scrollIntoView = () => undefined;

afterEach(() => {
  cleanup();
  typed.pending = null;
});

const book = (ids: number[], content = 'old'): CharacterBook => ({
  name: 'Test book',
  description: '',
  extensions: {},
  entries: ids.map((id) => ({ ...createBlankLorebookEntry(id), comment: `Entry ${id}`, content })),
});

function renderEditor() {
  const onChange = vi.fn<(book: CharacterBook) => void>();
  const editor = (lorebook: CharacterBook) => (
    <LorebookEditor
      lorebook={lorebook}
      onChange={onChange}
      setSelectedText={() => undefined}
      contextSectionIds={[]}
      aiConfig={{} as AIConfig}
      samplerSettings={{} as SamplerSettings}
      promptSettings={{} as PromptSettings}
      getContextContent={() => []}
      activeSection="lorebook"
    />
  );
  const { rerender } = render(editor(book([4, 7, 9])));
  return { onChange, receive: (next: CharacterBook) => rerender(editor(next)) };
}

const openTitle = () => (screen.getByLabelText('Entry title') as HTMLInputElement).value;

it('keeps the same entry open when an earlier one is deleted elsewhere', () => {
  const { onChange, receive } = renderEditor();
  fireEvent.click(screen.getByText('Entry 7'));
  receive(book([7, 9], 'new'));
  expect(openTitle()).toBe('Entry 7');

  fireEvent.change(screen.getByLabelText('Entry title'), { target: { value: 'Mine' } });
  expect(onChange.mock.lastCall?.[0].entries.map(({ id, comment, content }) => [id, comment, content])).toEqual([
    [7, 'Mine', 'new'],
    [9, 'Entry 9', 'new'],
  ]);
});

it('does not bring back an open entry deleted elsewhere, or undo the other changes', () => {
  const { onChange, receive } = renderEditor();
  fireEvent.click(screen.getByText('Entry 7'));
  typed.pending = 'last words';
  receive(book([4, 9], 'new'));
  expect(openTitle()).toBe('Entry 9');
  expect(onChange).not.toHaveBeenCalled();
});
