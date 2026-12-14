import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/db/characterTypes';
import { AIService } from '../../src/services/AIService';
import { createMessageBilling, formatCosts } from '../../src/components/ai/utils/messageBilling';
import type { ChatMessage } from '../../src/components/ai/types';
import { lookupNanoGPTCharge, NanoGPTBilling } from '../../src/services/providers/nanoGPTBilling';

const config = { ...DEFAULT_SETTINGS.ai, baseUrl: 'https://nano-gpt.com/api/v1', apiKey: 'test', modelId: 'test' };
const messages = [{ role: 'user' as const, content: 'hi' }];
const row: ChatMessage = { id: 'a', timestamp: 1, role: 'assistant', content: 'hi' };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('NanoGPT billing', () => {
  it('requests non-stream usage and respects a subscription zero over a pricing estimate', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({
      choices: [{ message: { content: 'hi' } }],
      usage: { cost: 0, currency: 'USD' },
      x_nanogpt_pricing: { cost: 0.01, currency: 'USD', isEstimate: true },
    }, { headers: { 'X-Request-ID': 'req_original' } }));
    vi.stubGlobal('fetch', fetch);
    const service = new AIService({ ...config, enableStreaming: false }, DEFAULT_SETTINGS.sampler);
    const billing = createMessageBilling(config, { current: [] }, { current: true }, vi.fn(), vi.fn());
    service.onBilling = billing.collect;
    await service.chat(messages);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ include_usage: true });
    expect(billing.attach(row).stats?.costs).toEqual([{ amount: 0, currency: 'USD' }]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('reads the finish chunk without cache mode and reconciles a fallback ID after the reply', async () => {
    vi.useFakeTimers();
    const chunk = {
      choices: [{ delta: { content: 'hi' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 100, cache_read_input_tokens: 80 },
      x_nanogpt_pricing: { requestId: 'req_answer', cost: 0.2, isEstimate: true, currency: 'USD' },
    };
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n', {
        headers: { 'X-Request-ID': 'req_first' },
      }))
      .mockResolvedValueOnce(new Response(null, { status: 404, headers: { 'Retry-After': '35' } }))
      .mockResolvedValueOnce(Response.json({ request_id: 'req_answer', cost: '0.01234567', currency: 'XNO' }));
    vi.stubGlobal('fetch', fetch);
    const service = new AIService({ ...config, enableStreaming: true }, DEFAULT_SETTINGS.sampler);
    const history = { current: [] as ChatMessage[] };
    const persist = vi.fn();
    const billing = createMessageBilling(config, history, { current: true }, vi.fn(), persist);
    service.onBilling = billing.collect;
    const reply = await service.chat(messages, undefined, vi.fn());
    expect(reply.usage).toEqual({ promptTokens: 100, cachedTokens: 80 });
    expect(JSON.parse(fetch.mock.calls[0][1].body).stream_options).toEqual({ include_usage: true });
    history.current.push(billing.attach(row));
    expect(history.current[0].stats?.costs).toEqual([{ amount: 0.2, currency: 'USD', estimated: true }]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(String(fetch.mock.calls[1][0])).toBe('https://nano-gpt.com/api/v1/usage/requests/req_answer');
    expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer test');
    await vi.advanceTimersByTimeAsync(34999);
    expect(fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1002);
    expect(history.current[0].stats?.costs).toEqual([{ amount: 0.01234567, currency: 'XNO' }]);
    expect(persist).toHaveBeenCalledWith(history.current[0]);
    expect(JSON.stringify(history.current)).not.toContain('req_answer');
  });

  it('captures the original request ID even if a stream fails before usage arrives', async () => {
    const body = 'data: {"choices":[{"delta":{"content":"partial"}}]}\n\ndata: {"error":{"message":"disconnected"}}\n\n';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, {
      headers: { 'X-Request-ID': 'req_interrupted' },
    })));
    const service = new AIService({ ...config, enableStreaming: true }, DEFAULT_SETTINGS.sampler);
    const collect = vi.fn();
    service.onBilling = collect;
    await expect(service.chat(messages, undefined, vi.fn())).rejects.toThrow('disconnected');
    expect(collect).toHaveBeenCalledWith({ requestId: 'req_interrupted', cost: null });
  });

  it('does not recreate deleted messages or carry charges into the next agent message', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
      request_id: 'req_late', cost: '0.001', currency: 'USD',
    })));
    const persist = vi.fn();
    const history = { current: [] as ChatMessage[] };
    const billing = createMessageBilling(config, history, { current: true }, vi.fn(), persist);
    billing.collect({ requestId: 'req_late', cost: null });
    billing.collect({ requestId: null, cost: { amount: 0, currency: 'USD' } });
    const first = billing.attach(row);
    expect(first.stats?.costs).toHaveLength(2);
    history.current = [billing.attach({ ...row, id: 'replacement' })];
    await vi.advanceTimersByTimeAsync(2000);
    expect(persist).not.toHaveBeenCalled();
    expect(history.current[0].stats).toBeUndefined();
  });

  it('keeps cumulative agent costs without repeating billing requests', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValue(Response.json({ request_id: 'req_first', cost: '0.01', currency: 'USD' }));
    vi.stubGlobal('fetch', fetch);
    const history = { current: [] as ChatMessage[] };
    const billing = createMessageBilling(config, history, { current: true }, vi.fn(), vi.fn());
    billing.collect({ requestId: 'req_first', cost: null });
    history.current.push(billing.attach({ ...row, stats: { agentRun: { requests: 1, responses: 1 } } }));
    billing.collect({ requestId: null, cost: { currency: 'USD', amount: 0.02 } });
    history.current.push(billing.attach({ ...row, id: 'b', stats: { agentRun: { requests: 2, responses: 2 } } }));
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(history.current.map(message => formatCosts(message.stats?.costs ?? []))).toEqual([['Cost: 0.01 USD'], ['Cost: 0.03 USD']]);
  });

  it('keeps currencies separate, marks missing charges, and does not add cache cost twice', () => {
    const billing = new NanoGPTBilling(null);
    billing.read({ usage: { cost: 0.01, currency: 'USD' }, x_nanogpt_pricing: { currency: 'USD', cacheCost: 0.001 } });
    expect(formatCosts([billing.record.cost])).toEqual(['Cost: 0.01 USD', 'Cache cost: 0.001 USD']);
    expect(formatCosts([billing.record.cost, billing.record.cost, null, { amount: 1, currency: 'XNO', estimated: true }]))
      .toEqual(['Cost (partial): 0.02 USD', 'Estimated cost (partial): 1 XNO']);
    expect(formatCosts([null])).toEqual(['Cost unavailable']);
  });

  it('leaves cost unknown on browser failures, invalid values or an unrelated host', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockRejectedValue(new TypeError('blocked'));
    vi.stubGlobal('fetch', fetch);
    const billing = new NanoGPTBilling('req_original');
    billing.read({ usage: { cost: null, currency: 'USD' } });
    expect(billing.record).toEqual({ requestId: 'req_original', cost: null });
    expect(await lookupNanoGPTCharge({ ...config, baseUrl: 'https://example.com/v1' }, 'req_original')).toBeNull();
    const pending = lookupNanoGPTCharge(config, 'req_original');
    await vi.advanceTimersByTimeAsync(2000);
    expect(await pending).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
