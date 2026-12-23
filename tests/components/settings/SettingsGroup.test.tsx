// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SettingsGroup } from '../../../src/components/settings/components/SettingsGroup';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = 'test-group-open';
let root: Root;
let host: HTMLDivElement;

const mount = () => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root.render(
      <SettingsGroup title="Account" collapsible defaultOpen storageKey={KEY}>
        <p>usage</p>
      </SettingsGroup>,
    ),
  );
};
const unmount = () => {
  act(() => root.unmount());
  host.remove();
};
const toggle = () => act(() => host.querySelector('button')!.click());

beforeEach(() => localStorage.removeItem(KEY));
afterEach(unmount);

describe('SettingsGroup with a storage key', () => {
  it('uses the default until toggled, then remembers the choice', () => {
    mount();
    expect(host.textContent).toContain('usage');

    toggle();
    unmount();
    mount();
    expect(host.textContent).not.toContain('usage');

    toggle();
    unmount();
    mount();
    expect(host.textContent).toContain('usage');
  });
});
