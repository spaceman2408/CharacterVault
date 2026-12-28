// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AgentReviewModal } from '../../../src/agent/review/AgentReviewModal';
import type { AgentReviewChange } from '../../../src/agent/review/types';

beforeAll(() => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

const changes: AgentReviewChange[] = [
  { id: 'field:description', kind: 'field', fieldId: 'description', label: 'Description', before: 'One two three.', after: 'One two four.' },
  { id: 'field:scenario', kind: 'field', fieldId: 'scenario', label: 'Scenario', before: 'Calm.', after: 'Calm and kind.' },
];

function renderModal() {
  render(
    <AgentReviewModal reviewId="review-1"
      groups={[{ key: 'own', type: 'character', changes }]}
      isApplying={false}
      onApply={vi.fn()}
      onDiscard={vi.fn()}
      onMinimize={vi.fn()}
    />,
  );
}

function row(label: string): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`(Expand|Collapse) ${label}$`) }).closest('article') as HTMLElement;
}

describe('AgentReviewModal', () => {
  it('takes commas and spaces while typing lorebook keys', () => {
    const onApply = vi.fn();
    render(<AgentReviewModal reviewId="review-1" isApplying={false} onApply={onApply} onDiscard={vi.fn()} onMinimize={vi.fn()} groups={[{
      key: 'own', type: 'lorebook', changes: [{ id: 'entry:1', kind: 'entry-added', entryId: 1, title: 'Fog', keys: ['lighthouse'], content: 'Thick.' }],
    }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit proposed Fog' }));
    const input = screen.getByLabelText('Edited keys for Fog') as HTMLInputElement;
    for (const letter of ', sea fog') fireEvent.change(input, { target: { value: input.value + letter } });
    expect(input.value).toBe('lighthouse, sea fog');
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1' }));
    expect(onApply.mock.calls[0][0].own['entry:1'].editedKeys).toEqual(['lighthouse', 'sea fog']);
  });

  it('keeps edits and denials when it is closed and opened again', () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: 'Edit proposed Description' }));
    fireEvent.change(screen.getByLabelText('Edited Description'), { target: { value: 'My own text.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Deny Scenario' }));
    cleanup();

    renderModal();
    expect(screen.getByRole('button', { name: 'Approve Scenario' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit proposed Description' }));
    expect((screen.getByLabelText('Edited Description') as HTMLTextAreaElement).value).toBe('My own text.');
  });

  it('compares persona description tokens against the current review edit', () => {
    render(<AgentReviewModal reviewId="review-1" groups={[{ key: 'own', type: 'persona', changes: [{
      id: 'description', kind: 'persona', label: 'Description', before: 'A', after: '', conflict: false,
    }] }]} isApplying={false} onApply={vi.fn()} onDiscard={vi.fn()} onMinimize={vi.fn()} />);
    const tokens = screen.getByTitle('Estimated description tokens');
    expect(tokens.textContent).toBe('1 → 0 tokens (-1)');
    fireEvent.click(screen.getByRole('button', { name: 'Edit proposed Description' }));
    fireEvent.change(screen.getByLabelText('Edited Description'), { target: { value: 'B' } });
    expect(tokens.textContent).toBe('1 → 1 tokens');
  });

  it('shows word counts on collapsed rows and the diff only on open ones', () => {
    renderModal();

    expect(within(row('Description')).getByText('Original')).toBeTruthy();
    expect(within(row('Scenario')).getByText('+2')).toBeTruthy();
    expect(within(row('Scenario')).queryByText('Original')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Expand Scenario' }));
    expect(within(row('Scenario')).getByText('Original')).toBeTruthy();
  });

  it('hides the diff while editing or denied, and keeps the counts', () => {
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'Edit proposed Description' }));
    expect(within(row('Description')).queryByText('Original')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Edited Description' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Stop editing Description' }));
    fireEvent.click(screen.getByRole('button', { name: 'Deny Description' }));
    expect(within(row('Description')).queryByText('Original')).toBeNull();
    expect(within(row('Description')).getByText('+1')).toBeTruthy();
  });

  it('starts a conflict open and denied, and keeps other decisions when one appears', () => {
    const onApply = vi.fn();
    const props = { isApplying: false, onApply, onDiscard: vi.fn(), onMinimize: vi.fn() };
    const { rerender } = render(<AgentReviewModal reviewId="review-1" {...props} groups={[{ key: 'own', type: 'character', changes }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Expand Scenario' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit proposed Scenario' }));
    fireEvent.change(screen.getByLabelText('Edited Scenario'), { target: { value: 'My edit.' } });

    rerender(<AgentReviewModal reviewId="review-1" {...props} groups={[{ key: 'own', type: 'character', changes: [{ ...changes[0], conflict: true }, changes[1]] }]} />);
    expect(within(row('Description')).getByText('You changed this too. Approve to replace yours.')).toBeTruthy();
    expect(within(row('Description')).getByText('Yours')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1' }));
    expect(onApply).toHaveBeenCalledWith({
      own: {
        'field:description': { approved: false },
        'field:scenario': { approved: true, edited: 'My edit.' },
      },
    });
  });

  it('keeps the same field of two items apart', () => {
    const onApply = vi.fn();
    render(<AgentReviewModal reviewId="review-1"
      groups={[
        { key: 'own', type: 'character', changes: [changes[0]] },
        { key: 'c2', type: 'character', name: 'Maren', changes: [changes[0]] },
        { key: 'gone', type: 'lorebook', name: 'Coast', changes: [] },
      ]}
      isApplying={false} onApply={onApply} onDiscard={vi.fn()} onMinimize={vi.fn()}
    />);
    expect(screen.getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual(['This card', 'Marencard']);
    fireEvent.click(screen.getAllByRole('button', { name: 'Deny Description' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1' }));
    expect(onApply).toHaveBeenCalledWith({
      own: { 'field:description': { approved: false } },
      c2: { 'field:description': { approved: true } },
      gone: {},
    });
  });

  it('names the item when only another one changed', () => {
    render(<AgentReviewModal reviewId="review-1"
      groups={[{ key: 'c2', type: 'character', name: 'Maren', changes: [changes[0]] }]}
      isApplying={false} onApply={vi.fn()} onDiscard={vi.fn()} onMinimize={vi.fn()}
    />);
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Marencard');
  });
});
