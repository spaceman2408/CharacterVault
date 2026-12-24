// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ working: new Set<string>(), reviews: new Set<string>() }));

vi.mock('../../../src/agent/session/sessions', () => ({
  isAgentWorking: (_: string, id: string) => state.working.has(id),
  subscribeSessions: () => () => undefined,
}));
vi.mock('../../../src/services/agentReviewStore', () => ({
  reviewStore: { hasChangesFor: async ({ ownerId }: { ownerId: string }) => state.reviews.has(ownerId) },
}));

import { useAgentDeleteNote } from '../../../src/agent/ui/useAgentWorking';
import { AGENT_NAME } from '../../../src/utils/agentName';

function Note({ ids }: { ids: string[] }) {
  const { warning, working } = useAgentDeleteNote('character', ids);
  return <button data-working={working}>{warning || 'nothing'}</button>;
}

afterEach(() => {
  cleanup();
  state.working.clear();
  state.reviews.clear();
});

describe('what a delete confirm says about the agent', () => {
  const note = async (...ids: string[]) => {
    render(<Note ids={ids} />);
    fireEvent.click(await screen.findByRole('button'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return screen.getByRole('button').textContent;
  };

  it('says nothing for an item it is not using', async () => {
    state.working.add('other');
    expect(await note('a')).toBe('nothing');
  });

  it('names a run and a waiting review on one item', async () => {
    state.working.add('a');
    state.reviews.add('a');
    expect(await note('a')).toBe(`${AGENT_NAME} is still working on it and will stop. It has changes from ${AGENT_NAME} waiting for review.`);
  });

  it('tells a run apart from a review that is only waiting', async () => {
    state.reviews.add('a');
    await note('a');
    expect(screen.getByRole('button').dataset.working).toBe('false');
    cleanup();
    state.working.add('a');
    await note('a');
    expect(screen.getByRole('button').dataset.working).toBe('true');
  });

  it('counts them when deleting several', async () => {
    state.working.add('a').add('b');
    state.reviews.add('c');
    expect(await note('a', 'b', 'c')).toBe(
      `${AGENT_NAME} is still working on 2 of them and will stop. Changes from ${AGENT_NAME} are waiting for review in 1 of them.`,
    );
  });
});
