// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { PersonaPicker } from '../../../src/components/personas/PersonaPicker';

afterEach(cleanup);

const items = [
  { id: 'a', name: 'Sam', description: 'Pilot' },
  { id: 'b', name: 'Sam', description: 'Astronaut' },
];

function Harness() {
  const [value, setValue] = useState(items[0]);
  return (
    <>
      <PersonaPicker label="Switch persona" items={items} value={value} onChange={item => setValue(item)} />
      <output>{value.description}</output>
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
