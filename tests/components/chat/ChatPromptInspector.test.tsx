// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { AssembledChatPrompt } from '../../../src/services/chat';
import { summarizePrompt } from '../../../src/services/chat';
import { ChatPromptInspector } from '../../../src/pages/chat/ChatPromptInspector';

const prompt = {
  mode: 'reply',
  parts: [
    { section: 'main', message: { role: 'system', content: 'Be vivid.' }, tokens: 100 },
    { section: 'description', message: { role: 'system', content: 'A jester.' }, tokens: 300 },
    { section: 'history', message: { role: 'user', content: 'Hi' }, tokens: 50 },
    { section: 'history', message: { role: 'assistant', content: 'Hello' }, tokens: 50 },
  ],
  messages: [],
  tokens: 500,
  inputBudget: 1000,
  contextLength: 2000,
  maxTokens: 900,
  history: { included: 2, total: 3 },
  examples: { included: 0, total: 0 },
  worldInfo: null,
} as unknown as AssembledChatPrompt;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('sums the prompt by section', () => {
  expect(summarizePrompt(prompt).sections).toEqual([
    { section: 'main', tokens: 100, count: 1 },
    { section: 'description', tokens: 300, count: 1 },
    { section: 'history', tokens: 100, count: 2 },
  ]);
});

it('shows a color-coded makeup and hides details in the simple view', () => {
  render(<ChatPromptInspector preview={prompt} lastSent={null} message={null} onClose={() => {}} />);
  expect(screen.getByText('Character card')).toBeTruthy();
  expect(screen.getByText('60%')).toBeTruthy();
  expect(screen.getByText('Sections')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Simple' }));
  expect(screen.queryByText('Sections')).toBeNull();
  expect(localStorage.getItem('cv.chat.inspectorDetail')).toBe('simple');
});

it('shows the recursive source saved with a reply alongside older entries', () => {
  const sent = {
    ...summarizePrompt(prompt),
    worldInfo: {
      tokens: 30, budget: 100,
      entries: [
        { label: 'Vantage', reason: '"Vantage"', tokens: 10 },
        { label: 'Dispatch', reason: '"call"', tokens: 20, source: 'Entry “Vantage”', recursionLevel: 1 },
      ],
    },
  };
  render(
    <ChatPromptInspector preview={prompt} lastSent={null} onClose={() => {}}
      message={{ key: 'n:0', name: 'Jester', sent, rebuilt: prompt }} />
  );
  expect(screen.getByText('Vantage')).toBeTruthy();
  expect(screen.getByText(/Recursion 1/)).toBeTruthy();
  expect(screen.getByText('Entry “Vantage”')).toBeTruthy();
});

it('opens on a message and flags a rebuilt prompt that no longer matches', () => {
  const sent = { ...summarizePrompt(prompt), tokens: 200 };
  render(
    <ChatPromptInspector
      preview={prompt}
      lastSent={null}
      message={{ key: 'n:0', name: 'Jester', sent, rebuilt: prompt }}
      onClose={() => {}}
    />,
  );
  expect(screen.getByText("What was sent for Jester's reply.")).toBeTruthy();
  expect(screen.getByText(/~500 tokens now, ~200 when sent/)).toBeTruthy();
});
