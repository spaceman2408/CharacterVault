import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/db/characterTypes';
import type { AIConfig } from '../../src/db/characterTypes';
import { AIService, type ChatCompletionRequestBody } from '../../src/services/AIService';
import { clearCapabilityCaches } from '../../src/services/chatRequestRepair';

const TOOLS = [{ name: 'list_entries', description: 'List entries' }];

function config(overrides: Partial<AIConfig> = {}): AIConfig {
  return {
    ...DEFAULT_SETTINGS.ai,
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: 'sk-or-test',
    modelId: 'meta-llama/llama-3.3-70b-instruct',
    enableStreaming: false,
    enableReasoning: false,
    openRouter: { exactoForAgent: true, sort: 'price' },
    ...overrides,
  };
}

function captureRequests(): ChatCompletionRequestBody[] {
  const bodies: ChatCompletionRequestBody[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(
        JSON.stringify({
          id: 'gen',
          object: 'chat.completion',
          created: 0,
          model: 'meta-llama/llama-3.3-70b-instruct',
          choices: [{ index: 0, message: { role: 'assistant', content: 'Hi' }, finish_reason: 'stop' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    })
  );
  return bodies;
}

describe('OpenRouter Exacto for tool-calling requests', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends :exacto without host priority when the request has tools', async () => {
    const bodies = captureRequests();
    await new AIService(config(), DEFAULT_SETTINGS.sampler).chat(
      [{ role: 'user', content: 'hi' }],
      undefined,
      undefined,
      { tools: TOOLS }
    );

    expect(bodies[0].model).toBe('meta-llama/llama-3.3-70b-instruct:exacto');
    expect(bodies[0].provider).toBeUndefined();
    expect(bodies[0].tools).toHaveLength(1);
  });

  it('leaves requests without tools, or off OpenRouter, unchanged', async () => {
    const bodies = captureRequests();
    await new AIService(config(), DEFAULT_SETTINGS.sampler).chat([{ role: 'user', content: 'hi' }]);
    await new AIService(
      config({ baseUrl: 'https://example.com/v1' }),
      DEFAULT_SETTINGS.sampler
    ).chat([{ role: 'user', content: 'hi' }], undefined, undefined, { tools: TOOLS });

    expect(bodies[0].model).toBe('meta-llama/llama-3.3-70b-instruct');
    expect(bodies[0].provider).toEqual({ sort: 'price' });
    expect(bodies[1].model).toBe('meta-llama/llama-3.3-70b-instruct');
    expect(bodies[1].provider).toBeUndefined();
  });
});

describe('OpenRouter data-policy errors', () => {
  const ZDR_ERROR = {
    error: {
      code: 404,
      message:
        'No endpoints found matching your data policy (Zero data retention). Configure: https://openrouter.ai/settings/privacy',
      metadata: { failed_routing_step: 'Filter by Data Policy' },
    },
  };

  function failWith(body: unknown) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(body), { status: 404 }))
    );
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('names the CharacterVault privacy filters that are on', async () => {
    failWith(ZDR_ERROR);
    const service = new AIService(
      config({ openRouter: { zdrOnly: true, denyDataCollection: true } }),
      DEFAULT_SETTINGS.sampler
    );

    await expect(service.chat([{ role: 'user', content: 'hi' }])).rejects.toMatchObject({
      message:
        'API error: No endpoints found matching your data policy (Zero data retention). Configure: https://openrouter.ai/settings/privacy Zero data retention only and No training on prompts are on in Settings → AI Config → OpenRouter Options.',
    });
  });

  it('adds nothing when the filters are off or the error is not about data policy', async () => {
    failWith(ZDR_ERROR);
    await expect(
      new AIService(config({ openRouter: {} }), DEFAULT_SETTINGS.sampler).chat([
        { role: 'user', content: 'hi' },
      ])
    ).rejects.toMatchObject({ message: `API error: ${ZDR_ERROR.error.message}` });

    failWith({ error: { code: 404, message: 'Model not found' } });
    await expect(
      new AIService(config({ openRouter: { zdrOnly: true } }), DEFAULT_SETTINGS.sampler).chat([
        { role: 'user', content: 'hi' },
      ])
    ).rejects.toMatchObject({ message: 'API error: Model not found' });
  });
});

describe('Reasoning toggle off switch', () => {
  const OPENROUTER = 'https://openrouter.ai/api/v1';
  const NANOGPT = 'https://nano-gpt.com/api/v1';

  afterEach(() => {
    vi.unstubAllGlobals();
    clearCapabilityCaches();
  });

  async function send(overrides: Partial<AIConfig>, baseUrl = OPENROUTER) {
    const bodies = captureRequests();
    await new AIService(config({ baseUrl, ...overrides }), DEFAULT_SETTINGS.sampler).chat([{ role: 'user', content: 'hi' }]);
    return bodies[0];
  }

  function rejectFirst(error: Record<string, unknown>): ChatCompletionRequestBody[] {
    const bodies: ChatCompletionRequestBody[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      if (bodies.length === 1) return Response.json({ error }, { status: 400 });
      return Response.json({ choices: [{ index: 0, message: { role: 'assistant', content: 'Hi' }, finish_reason: 'stop' }] });
    }));
    return bodies;
  }

  async function chat(overrides: Partial<AIConfig>, baseUrl = OPENROUTER) {
    return new AIService(config({ baseUrl, ...overrides }), DEFAULT_SETTINGS.sampler).chat([{ role: 'user', content: 'hi' }]);
  }

  it('turns reasoning off explicitly when the toggle is off', async () => {
    expect((await send({ enableReasoning: false })).reasoning).toEqual({ enabled: false });
    expect((await send({ enableReasoning: undefined })).reasoning).toEqual({ enabled: false });
    const on = await send({ enableReasoning: true, reasoningEffort: 'high' });
    expect(on.reasoning).toEqual({ enabled: true, effort: 'high' });
    const nano = await send({ enableReasoning: false }, NANOGPT);
    expect(nano.reasoning_effort).toBe('none');
    expect(nano.include_usage).toBe(true);
    expect((await send({ enableReasoning: true, reasoningEffort: 'high' }, NANOGPT)).reasoning_effort).toBe('high');
    const other = await send({ enableReasoning: false }, 'https://example.com/v1');
    expect(other.reasoning).toBeUndefined();
    expect(other.reasoning_effort).toBeUndefined();
  });

  it('drops only the off switch for models that require reasoning, then stops sending it', async () => {
    const bodies = rejectFirst({ code: 400, message: 'Reasoning is mandatory for this endpoint and cannot be disabled.' });
    expect((await chat({ enableReasoning: false })).content).toBe('Hi');
    expect(bodies[0].reasoning).toEqual({ enabled: false });
    expect(bodies[1].reasoning).toBeUndefined();
    await chat({ enableReasoning: false });
    expect(bodies[2].reasoning).toBeUndefined();
    await chat({ enableReasoning: true, reasoningEffort: 'high' });
    expect(bodies[3].reasoning).toEqual({ enabled: true, effort: 'high' });
  });

  it('keeps usage reporting when a NanoGPT model requires reasoning', async () => {
    const bodies = rejectFirst({
      code: 'reasoning_required',
      param: 'reasoning.enabled',
      message: 'This model requires adaptive thinking. Choose low, medium, high, xhigh, or max reasoning effort.',
    });
    expect((await chat({ enableReasoning: false }, NANOGPT)).content).toBe('Hi');
    expect(bodies[0].reasoning_effort).toBe('none');
    expect(bodies[1].reasoning_effort).toBeUndefined();
    expect(bodies[1].include_usage).toBe(true);
    await chat({ enableReasoning: true, reasoningEffort: 'high' }, NANOGPT);
    expect(bodies[2].reasoning_effort).toBe('high');
  });

  it('falls back to the lowest effort a model allows when it cannot turn reasoning off', async () => {
    const bodies = rejectFirst({
      code: 'unsupported_reasoning_effort',
      param: 'reasoning_effort',
      message: 'Invalid value for reasoning_effort on model "moonshotai/kimi-k3.1-pro": "none". Supported values are: low, high, max.',
    });
    await chat({ enableReasoning: false }, NANOGPT);
    expect(bodies[1].reasoning_effort).toBe('low');
    await chat({ enableReasoning: false }, NANOGPT);
    expect(bodies).toHaveLength(3);
    expect(bodies[2].reasoning_effort).toBe('low');
  });
});
