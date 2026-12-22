// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LorebookEditor } from '../../../src/components/editor/lorebook/LorebookEditor';
import { createBlankLorebookEntry } from '../../../src/components/editor/lorebook/utils';
import type { AIConfig, CharacterBook, PromptSettings, SamplerSettings } from '../../../src/db/characterTypes';
import type { EditorEntry } from '../../../src/utils/editorEntry';

vi.mock('../../../src/hooks', async () => {
  const react = await import('react');
  return {
    useAIEditor: () => ({
      editorRef: react.useRef(null),
      payloadPreviewModal: null,
      flushPendingPersist: () => undefined,
    }),
  };
});

const scrollIntoView = vi.fn();
Element.prototype.scrollIntoView = scrollIntoView;

afterEach(() => {
  cleanup();
  scrollIntoView.mockClear();
});

const book: CharacterBook = {
  name: 'Test book',
  description: '',
  extensions: {},
  entries: [4, 7, 9].map((id) => ({ ...createBlankLorebookEntry(id), comment: `Entry ${id}` })),
};

function renderEditor(initialEntry?: EditorEntry) {
  const onEntryViewed = vi.fn();
  render(
    <LorebookEditor
      lorebook={book}
      onChange={() => undefined}
      setSelectedText={() => undefined}
      contextSectionIds={[]}
      aiConfig={{} as AIConfig}
      samplerSettings={{} as SamplerSettings}
      promptSettings={{} as PromptSettings}
      getContextContent={() => []}
      activeSection="lorebook"
      initialEntry={initialEntry}
      onEntryViewed={onEntryViewed}
    />,
  );
  return onEntryViewed;
}

describe('LorebookEditor initial entry', () => {
  it('starts on the given entry and scrolls its row into view', () => {
    const onEntryViewed = renderEditor({ id: 9, open: true });
    expect(onEntryViewed).toHaveBeenLastCalledWith({ id: 9, open: true });
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it('starts on the first entry when the given one is gone', () => {
    const onEntryViewed = renderEditor({ id: 5, open: true });
    expect(onEntryViewed).toHaveBeenLastCalledWith({ id: 4, open: false });
  });

  it('reports the entry you pick', () => {
    const onEntryViewed = renderEditor();
    fireEvent.click(screen.getByText('Entry 7'));
    expect(onEntryViewed).toHaveBeenLastCalledWith({ id: 7, open: true });
  });
});
