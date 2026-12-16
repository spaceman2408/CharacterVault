import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/db/characterTypes';
import { getProviderSelectionId, NanoGPTProvider } from '../../src/services/providers';

const config = {
  ...DEFAULT_SETTINGS.ai,
  baseUrl: 'https://nano-gpt.com/api/v1',
  apiKey: 'test',
  modelId: 'deepseek/deepseek-v4.1-flash',
  selectedProvider: 'relace',
};

describe('NanoGPT provider selection', () => {
  it('sends the selected provider', () => {
    expect(new NanoGPTProvider().getChatHeaders(config)['X-Provider']).toBe('relace');
    expect(getProviderSelectionId(config)).toBe('relace');
  });

  it('drops the provider when subscription models only is on', () => {
    const subOnly = { ...config, subscriptionModelsOnly: true };
    expect(new NanoGPTProvider().getChatHeaders(subOnly)).not.toHaveProperty('X-Provider');
    expect(getProviderSelectionId(subOnly)).toBeUndefined();
  });

  it('keeps the provider when pay-as-you-go is forced', () => {
    const paygo = { ...config, subscriptionModelsOnly: true, billingMode: 'paygo' as const };
    expect(new NanoGPTProvider().getChatHeaders(paygo)['X-Provider']).toBe('relace');
    expect(getProviderSelectionId(paygo)).toBe('relace');
  });
});
