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
