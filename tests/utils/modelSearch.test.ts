import { describe, expect, it } from 'vitest';
import { filterModels, sortModelsByName } from '../../src/utils/modelSearch';

const model = (id: string) => ({ id, name: id });
const ids = (list: Array<{ id: string }>) => list.map((m) => m.id);

const catalog = [
  model('deepseek/deepseek-v4.1-flash'),
  model('deepseek-ai/deepseek-v4.1-flash-thinking'),
  model('deepseek/deepseek-v3.2'),
  model('moonshotai/kimi-k3.1-pro'),
  model('openai/gpt-6.1-sol'),
];

describe('filterModels', () => {
  it('returns everything for an empty query', () => {
    expect(filterModels(catalog, '  ')).toBe(catalog);
  });

  it('matches every word in any order', () => {
    expect(ids(filterModels(catalog, 'deepseek 4'))).toEqual([
      'deepseek/deepseek-v4.1-flash',
      'deepseek-ai/deepseek-v4.1-flash-thinking',
    ]);
    expect(ids(filterModels(catalog, 'flash deepseek thinking'))).toEqual([
      'deepseek-ai/deepseek-v4.1-flash-thinking',
    ]);
  });

  it('ignores punctuation as a fallback', () => {
    expect(ids(filterModels(catalog, 'deepseekv41'))).toHaveLength(2);
    expect(ids(filterModels(catalog, 'kimi k3.1'))).toEqual(['moonshotai/kimi-k3.1-pro']);
  });

  it('ranks matches at the start of a word first', () => {
    expect(ids(filterModels(catalog, 'pro'))[0]).toBe('moonshotai/kimi-k3.1-pro');
    expect(ids(filterModels(catalog, 'sol'))).toEqual(['openai/gpt-6.1-sol']);
  });

  it('matches numbers only where a number starts', () => {
    const withDates = [model('deepseek-v3-0324'), ...catalog];
    expect(ids(filterModels(withDates, 'deepseek 4'))).not.toContain('deepseek-v3-0324');
    expect(ids(filterModels(withDates, 'deepseek 0324'))).toEqual(['deepseek-v3-0324']);
    expect(ids(filterModels(withDates, 'deepseek 41'))).toHaveLength(2);
  });

  it('finds nothing when a word is missing', () => {
    expect(filterModels(catalog, 'deepseek claude')).toEqual([]);
  });
});

describe('sortModelsByName', () => {
  it('sorts by the model part, not the maker', () => {
    expect(
      ids(
        sortModelsByName([
          model('zai/glm-5'),
          model('deepseek/deepseek-v4.1-flash'),
          model('deepseek-ai/deepseek-v10'),
          model('anthropic/claude-opus-5.5'),
          model('deepseek-ai/deepseek-v4.1-flash'),
        ])
      )
    ).toEqual([
      'anthropic/claude-opus-5.5',
      'deepseek-ai/deepseek-v4.1-flash',
      'deepseek/deepseek-v4.1-flash',
      'deepseek-ai/deepseek-v10',
      'zai/glm-5',
    ]);
  });
});
