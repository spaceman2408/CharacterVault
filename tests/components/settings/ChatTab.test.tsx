// @vitest-environment jsdom
import { useEffect, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { createDefaultDraft } from '../../../src/components/settings/hooks/useSettingsDraft';
import { ChatTab } from '../../../src/components/settings/tabs/ChatTab';
import type { SettingsDraft } from '../../../src/components/settings/types';

afterEach(cleanup);

function setup() {
  const seen = { draft: createDefaultDraft() };
  const record = (draft: SettingsDraft) => {
    seen.draft = draft;
  };
  const Host = () => {
    const [draft, setDraft] = useState(seen.draft);
    useEffect(() => record(draft), [draft]);
    return <ChatTab draft={draft} setDraft={setDraft} />;
  };
  render(<Host />);
  return seen;
}

it('gives every duplicated preset its own name', () => {
  const seen = setup();
  const active = screen.getByLabelText<HTMLSelectElement>('Active preset');
  const original = active.value;
  fireEvent.click(screen.getByRole('button', { name: 'Duplicate preset' }));
  fireEvent.change(active, { target: { value: original } });
  fireEvent.click(screen.getByRole('button', { name: 'Duplicate preset' }));
  expect(seen.draft.chat.presets.map((p) => p.name)).toEqual(['Default', 'Default copy', 'Default copy (2)']);
});

it('lets a world info number be cleared and retyped', () => {
  const seen = setup();
  const box = screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Context budget (%)' });
  const budget = () => seen.draft.chat.presets[0].worldInfo.budgetPercent;
  fireEvent.change(box, { target: { value: '' } });
  expect(box.value).toBe('');
  expect(budget()).toBe(25);
  fireEvent.change(box, { target: { value: '5' } });
  fireEvent.change(box, { target: { value: '50' } });
  expect(budget()).toBe(50);

  fireEvent.change(box, { target: { value: '500' } });
  fireEvent.blur(box);
  expect(box.value).toBe('100');
  fireEvent.change(box, { target: { value: '' } });
  fireEvent.blur(box);
  expect(box.value).toBe('100');
});

it('keeps a separate prompt for each person', () => {
  const seen = setup();
  const person = screen.getByLabelText('Impersonate in');
  fireEvent.change(screen.getByLabelText('1st person prompt'), { target: { value: 'As I: {{input}}' } });
  fireEvent.change(person, { target: { value: 'third' } });
  expect(screen.getByLabelText<HTMLTextAreaElement>('3rd person prompt').value).toMatch(/in third person/);
  fireEvent.change(person, { target: { value: 'first' } });
  expect(screen.getByLabelText<HTMLTextAreaElement>('1st person prompt').value).toBe('As I: {{input}}');
  expect(seen.draft.chat.personPrompts).toEqual({ first: 'As I: {{input}}' });
  fireEvent.click(screen.getByRole('checkbox', { name: /Guide buttons/ }));
  expect(screen.queryByLabelText('Guide prompt')).toBeNull();
});
