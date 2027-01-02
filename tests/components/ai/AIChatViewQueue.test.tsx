// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AIChatView, type AIChatViewProps } from '../../../src/components/ai/AIChatView';

afterEach(cleanup);

function renderView(props: Partial<AIChatViewProps> = {}) {
  const handleAsk = vi.fn(async () => true);
  render(
    <AIChatView
      title="Vega" emptyTitle="" emptyBody="" placeholder="Tell Vega" contextLabels={[]} contextEmptyHint=""
      chatHistory={[{ id: 'u', role: 'user', content: 'Hi', timestamp: 0 }]} isProcessing error={null}
      isStreaming={false} streamingContent="" streamingReasoning="" handleAsk={handleAsk}
      handleRegenerate={async () => undefined} handleNewChat={() => undefined} handleDeleteMessage={() => undefined}
      handleAbort={() => undefined} clearError={() => undefined} {...props}
    />,
  );
  return { handleAsk, box: screen.getByPlaceholderText<HTMLTextAreaElement>('Tell Vega') };
}

const queue = (message: NonNullable<AIChatViewProps['queue']>['message'] = null) => ({
  message, sendNow: vi.fn(), takeBack: vi.fn(() => message?.text ?? ''),
});

it('queues with Enter while processing, and keeps Stop beside it', () => {
  const { handleAsk, box } = renderView({ queue: queue() });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(handleAsk).not.toHaveBeenCalled();
  fireEvent.change(box, { target: { value: 'Shorter' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(handleAsk).toHaveBeenCalledWith('Shorter');
  expect(screen.getByTitle('Stop')).toBeTruthy();
});

it('only stops in a chat without a queue', () => {
  const { handleAsk, box } = renderView();
  fireEvent.change(box, { target: { value: 'Shorter' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(handleAsk).not.toHaveBeenCalled();
  expect(screen.queryByTitle('Queue message')).toBeNull();
});

it('puts the queued text back in the box to edit, before what is typed there', () => {
  const { box } = renderView({ queue: queue({ text: 'Shorter', now: false }) });
  fireEvent.change(box, { target: { value: 'next' } });
  fireEvent.click(screen.getByLabelText('Edit queued message'));
  expect(box.value).toBe('Shorter\n\nnext');
});
