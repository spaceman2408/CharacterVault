// @vitest-environment jsdom
import { useEffect, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_SUMMARY_PROMPT } from '../../../src/db/characterTypes';
import { normalizeChatSettings } from '../../../src/services/chat';
import { SummarySettings } from '../../../src/components/settings/components/SummarySettings';
import { createDefaultDraft, validateDraft } from '../../../src/components/settings/hooks/useSettingsDraft';
import type { SettingsDraft, SettingsPanelHelpers } from '../../../src/components/settings/types';

afterEach(cleanup);

const helpers = {
  modelsByBaseUrl: {}, fetchModelsForUrl: vi.fn(), isFetchingModelsForUrl: () => false, modelFetchErrorForUrl: () => null, openSection: vi.fn(),
} as unknown as SettingsPanelHelpers;

function setup(chat: Partial<SettingsDraft['chat']> = {}) {
  const base = createDefaultDraft();
  const seen = { draft: base };
  const record = (draft: SettingsDraft) => {
    seen.draft = draft;
  };
  const Host = () => {
    const [draft, setDraft] = useState<SettingsDraft>(() => ({ ...base, chat: { ...base.chat, ...chat } }));
    useEffect(() => record(draft), [draft]);
    return <SummarySettings draft={draft} setDraft={setDraft} helpers={helpers} />;
  };
  render(<Host />);
  return seen;
}

it('stores only an edited prompt and resets it after asking', () => {
  const seen = setup();
  const box = screen.getByLabelText<HTMLTextAreaElement>('Summary prompt');
  expect(box.value).toBe(DEFAULT_SUMMARY_PROMPT);
  expect(screen.queryByText('Reset to default')).toBeNull();
  fireEvent.change(box, { target: { value: 'Mine' } });
  expect(seen.draft.chat.summaryPrompt).toBe('Mine');
  fireEvent.click(screen.getByText('Reset to default'));
  expect(seen.draft.chat.summaryPrompt).toBe('Mine');
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  expect(seen.draft.chat.summaryPrompt).toBeUndefined();
  expect(box.value).toBe(DEFAULT_SUMMARY_PROMPT);
});

it('keeps the reminder off until asked and its interval in range', () => {
  const seen = setup();
  expect(seen.draft.chat).toMatchObject({ summaryReminder: false, summaryInterval: 30 });
  expect(screen.queryByLabelText('Every')).toBeNull();
  fireEvent.click(screen.getByLabelText('Remind me to summarize'));
  const box = screen.getByLabelText('Every');
  fireEvent.change(box, { target: { value: '4' } });
  fireEvent.blur(box);
  expect(seen.draft.chat).toMatchObject({ summaryReminder: true, summaryInterval: 10 });
});

it('jumps to the AI section', () => {
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Open AI settings' }));
  expect(helpers.openSection).toHaveBeenCalledWith('ai');
});

it('blocks saving a model choice without a model', () => {
  const draft = createDefaultDraft();
  const withModel = (modelId: string) =>
    validateDraft({ ...draft, chat: { ...draft.chat, summaryModel: { baseUrl: 'https://a.test/v1', modelId } } });
  expect(withModel('')).toContain('Summaries: choose a model');
  expect(withModel('m')).toBeNull();
});

it('keeps the prompt and model through a save, and drops blank ones', () => {
  const summaryModel = { baseUrl: 'https://a.test/v1', modelId: 'm' };
  expect(normalizeChatSettings({ summaryPrompt: 'Mine', summaryModel })).toMatchObject({ summaryPrompt: 'Mine', summaryModel });
  const plain = normalizeChatSettings({ summaryPrompt: ' ', summaryModel: { baseUrl: '', modelId: 'm' } });
  expect(plain).not.toHaveProperty('summaryPrompt');
  expect(plain).not.toHaveProperty('summaryModel');
});
