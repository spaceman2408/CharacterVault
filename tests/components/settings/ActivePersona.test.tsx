// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { ActivePersona } from '../../../src/components/settings/components/ActivePersona';
import { createDefaultDraft } from '../../../src/components/settings/hooks/useSettingsDraft';
import { withPersonaLibrary } from '../../../src/services/chat/personaLibrary';

afterEach(cleanup);

function Harness() {
  const [draft, setDraft] = useState(() => {
    const initial = createDefaultDraft();
    initial.chat = withPersonaLibrary(initial.chat, {
      version: 1, activeId: 'a',
      items: [
        { id: 'a', name: 'Sam', description: 'Pilot' },
        { id: 'b', name: 'Sam', description: 'Astronaut' },
      ],
    });
    return initial;
  });
  return (
    <>
      <ActivePersona draft={draft} setDraft={setDraft} />
      <output>{draft.chat.persona.description}</output>
    </>
  );
}

it('switches same-name personas by description and restores focus to the picker', () => {
  render(<Harness />);
  const picker = screen.getByRole('button', { name: /Switch persona/ });
  fireEvent.click(picker);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ASTRO' } });
  fireEvent.click(screen.getByRole('button', { name: /Astronaut/ }));
  expect(document.activeElement).toBe(picker);
  expect(picker.getAttribute('aria-expanded')).toBe('false');
  expect(screen.getByRole('status').textContent).toBe('Astronaut');
});
