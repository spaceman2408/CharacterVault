// @vitest-environment jsdom
import { useEffect, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SamplerGroup } from '../../../src/components/settings/tabs/SamplerGroup';
import { createDefaultDraft } from '../../../src/components/settings/hooks/useSettingsDraft';
import type { SettingsDraft } from '../../../src/components/settings/types';

const drafts: SettingsDraft[] = [];

afterEach(() => {
  cleanup();
  drafts.length = 0;
});

function Harness() {
  const [value, setValue] = useState<SettingsDraft>(() => {
    const initial = createDefaultDraft();
    return { ...initial, sampler: { ...initial.sampler, contextLength: 50000 } };
  });
  useEffect(() => {
    drafts.push(value);
  }, [value]);
  return <SamplerGroup draft={value} setDraft={setValue} />;
}

describe('custom context length field', () => {
  it('can be emptied and retyped', () => {
    render(<Harness />);
    const input = screen.getByLabelText('Custom context length in tokens') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
    expect(drafts[drafts.length - 1].sampler.contextLength).toBe(50000);

    fireEvent.change(input, { target: { value: '8000' } });
    fireEvent.blur(input);
    expect(input.value).toBe('8000');
    expect(drafts[drafts.length - 1].sampler.contextLength).toBe(8000);
  });

  it('restores the last value when left empty', () => {
    render(<Harness />);
    const input = screen.getByLabelText('Custom context length in tokens') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input.value).toBe('50000');
  });
});

describe('typed sampler values', () => {
  it.each([
    ['Top P value', 'topP', '0.99', 0.99, '0.99'],
    ['Top P value', 'topP', '0.001', 0, '0.00'],
    ['Top P value', 'topP', '0.987', 0.99, '0.99'],
    ['Top P value', 'topP', '5', 1, '1.00'],
    ['Top P value', 'topP', '-1', 0, '0.00'],
    ['Temperature value', 'temperature', '0.754', 0.75, '0.75'],
    ['Max tokens value', 'maxTokens', '2048', 2048, '2048'],
    ['Max tokens value', 'maxTokens', '5', 100, '100'],
  ] as const)('%s: %s typed as %s', (label, key, typed, saved, shown) => {
    render(<Harness />);
    const input = screen.getByLabelText(label) as HTMLInputElement;
    fireEvent.change(input, { target: { value: typed } });
    expect(input.value).toBe(typed);
    expect(drafts[drafts.length - 1].sampler[key]).toBe(saved);
    fireEvent.blur(input);
    expect(input.value).toBe(shown);
  });
});
