// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LorebookEditor } from '../../../src/components/editor/lorebook/LorebookEditor';
import { createBlankLorebookEntry } from '../../../src/components/editor/lorebook/utils';
import type {
  AIConfig,
  CharacterBook,
  PromptSettings,
  SamplerSettings,
} from '../../../src/db/characterTypes';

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

afterEach(cleanup);

function book(): CharacterBook {
  return {
    name: 'Test book',
    description: '',
    extensions: {},
    entries: ['A', 'B', 'C'].map((letter, id) => ({
      ...createBlankLorebookEntry(id),
      comment: `Entry ${letter}`,
      content: `Lore ${letter}`,
    })),
  };
}

function renderEditor(onChange: (book: CharacterBook) => void) {
  return render(
    <LorebookEditor
      lorebook={book()}
      onChange={onChange}
      setSelectedText={() => undefined}
      contextSectionIds={[]}
      aiConfig={{} as AIConfig}
      samplerSettings={{} as SamplerSettings}
      promptSettings={{} as PromptSettings}
      getContextContent={() => []}
      activeSection="lorebook"
    />,
  );
}

describe('LorebookEditor bulk edit', () => {
  it('applies staged changes to the checked entries only, on Apply', () => {
    const onChange = vi.fn();
    renderEditor(onChange);

    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Entry A' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Entry C' }));

    const increase = screen.getByRole('button', { name: 'Increase Cooldown' });
    fireEvent.click(increase);
    fireEvent.click(increase);
    fireEvent.click(within(screen.getByRole('group', { name: 'Non-recursable' })).getByRole('button', { name: 'On' }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('2 changes')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Apply to 2 entries' }));

    const saved = onChange.mock.calls.at(-1)?.[0] as CharacterBook;
    expect(saved.entries[0]).toMatchObject({ excludeRecursion: true, extensions: { cooldown: 2 } });
    expect(saved.entries[1].excludeRecursion).toBeUndefined();
    expect(saved.entries[1].extensions).toEqual({});
    expect(saved.entries[2]).toMatchObject({ excludeRecursion: true, extensions: { cooldown: 2 } });
    expect(screen.getByText('No changes')).toBeTruthy();
  });

  it('asks before leaving select mode with unapplied changes', () => {
    const onChange = vi.fn();
    renderEditor(onChange);

    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Entry B' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Constant' })).getByRole('button', { name: 'On' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText('Discard unapplied changes?')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard' }));

    expect(screen.queryByRole('checkbox', { name: 'Select Entry B' })).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('LorebookEditor entry options', () => {
  it('saves cooldown for the open entry', () => {
    const onChange = vi.fn();
    renderEditor(onChange);

    fireEvent.click(screen.getByRole('button', { name: 'Entry options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Cooldown' }));

    const saved = onChange.mock.calls.at(-1)?.[0] as CharacterBook;
    expect(saved.entries[0].extensions).toEqual({ cooldown: 1 });
  });

  it('stays open when another entry is picked', () => {
    const onChange = vi.fn();
    renderEditor(onChange);

    fireEvent.click(screen.getByRole('button', { name: 'Entry options' }));
    fireEvent.click(screen.getByText('Entry B'));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Cooldown' }));

    const saved = onChange.mock.calls.at(-1)?.[0] as CharacterBook;
    expect(saved.entries[0].extensions).toEqual({});
    expect(saved.entries[1].extensions).toEqual({ cooldown: 1 });
  });
});
