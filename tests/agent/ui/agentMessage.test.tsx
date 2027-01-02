// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AgentItem } from '../../../src/agent/items/types';

const state = vi.hoisted(() => ({
  isProcessing: false,
  isHydrating: false,
  elsewhere: false,
  review: null as unknown,
  handleAsk: vi.fn(async () => true),
  toast: vi.fn(),
}));

vi.mock('../../../src/context', () => ({ useCharacterContext: () => ({ settings: null }) }));
vi.mock('../../../src/hooks/useOpenVaultItem', () => ({ useOpenVaultItem: () => vi.fn() }));
vi.mock('../../../src/utils/ephemeralToast', () => ({ showEphemeralToast: state.toast }));
vi.mock('../../../src/agent/ui/AgentChatPanel', () => ({ AgentChatPanel: () => null }));
vi.mock('../../../src/agent/ui/useOtherReviews', () => ({ useOtherReviews: () => [] }));
vi.mock('../../../src/agent/ui/usePendingReview', () => ({ usePendingReview: () => ({ review: state.review, open: false }) }));
vi.mock('../../../src/agent/ui/useAgentWorking', () => ({
  useWorkingInAnotherTab: () => state.elsewhere,
  useChangedFromAnotherChat: () => false,
}));
vi.mock('../../../src/agent/ui/useAgentSession', () => ({
  useAgentSession: () => ({
    ...state, chatHistory: [], toolEventsByMessageId: {}, errorByMessageId: {}, livePromptTokens: 1, busyAction: null,
  }),
}));

import { requestAgentChat } from '../../../src/agent/session/showAgent';
import { AgentChat } from '../../../src/agent/ui/AgentChat';
import { composerDraft, setComposerDraft } from '../../../src/components/ai/composerDrafts';

const item = { type: 'character', id: 'a', entries: [], changes: () => [] } as unknown as AgentItem<unknown>;
const chat = () => <AgentChat item={item} />;

beforeEach(() => {
  Object.assign(state, { isProcessing: false, isHydrating: false, elsewhere: false, review: null });
  state.handleAsk.mockClear();
  state.toast.mockClear();
  setComposerDraft('agent:character:a', '');
});
afterEach(cleanup);

it('sends a waiting message once, when the chat has loaded, even while he works', () => {
  state.isHydrating = true;
  requestAgentChat('character', 'a', 'hello');
  const view = render(chat());
  expect(state.handleAsk).not.toHaveBeenCalled();
  Object.assign(state, { isHydrating: false, isProcessing: true });
  view.rerender(chat());
  view.rerender(chat());
  expect(state.handleAsk.mock.calls).toEqual([['hello']]);
});

it('sends to a chat that is already open, but not another item’s message', () => {
  render(chat());
  act(() => requestAgentChat('character', 'b', 'not mine'));
  expect(state.handleAsk).not.toHaveBeenCalled();
  act(() => requestAgentChat('character', 'a', 'hello'));
  expect(state.handleAsk.mock.calls).toEqual([['hello']]);
});

it('puts it in the message box when another tab is working on the item', () => {
  state.elsewhere = true;
  requestAgentChat('character', 'a', 'hello');
  const view = render(chat());
  expect(state.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Your message wasn't sent" }));
  expect(composerDraft('agent:character:a')).toBe('hello');
  state.elsewhere = false;
  view.rerender(chat());
  expect(state.handleAsk).not.toHaveBeenCalled();
});

it('puts it in the message box, after what is typed there, when the run is refused', async () => {
  setComposerDraft('agent:character:a', 'typed before');
  state.handleAsk.mockResolvedValueOnce(false);
  requestAgentChat('character', 'a', 'hello');
  await act(async () => { render(chat()); });
  expect(composerDraft('agent:character:a')).toBe('typed before\n\nhello');
});

it('puts it in the message box while changes wait for review', () => {
  state.review = { id: 'a', own: {}, others: [] };
  requestAgentChat('character', 'a', 'hello');
  render(chat());
  expect(state.handleAsk).not.toHaveBeenCalled();
  expect(composerDraft('agent:character:a')).toBe('hello');
});
