const compact = (text: string) => text.replace(/[^a-z0-9]/g, '');

const modelPart = (id: string) => id.slice(id.lastIndexOf('/') + 1);

const byName = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Sort by the model part of the id (after the maker prefix), so one family stays together. */
export function sortModelsByName<T extends { id: string }>(models: T[]): T[] {
  return models.sort((a, b) => byName(modelPart(a.id), modelPart(b.id)) || byName(a.id, b.id));
}

const isDigit = (ch: string | undefined) => ch !== undefined && ch >= '0' && ch <= '9';
const isAlnum = (ch: string | undefined) => ch !== undefined && /[a-z0-9]/.test(ch);

/**
 * 0 = no match, 1 = match, 2 = match at the start of a word.
 * A word that starts with a digit only matches where a number starts, so "4" finds
 * "v4.1" but not "0324".
 */
function matchQuality(text: string, word: string): number {
  let best = 0;
  for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) {
    const prev = at > 0 ? text[at - 1] : undefined;
    if (isDigit(word[0]) && isDigit(prev)) continue;
    if (!isAlnum(prev) || isDigit(prev) !== isDigit(word[0])) return 2;
    best = 1;
  }
  return best;
}

/**
 * Every space-separated word must appear in the model's name or id, in any order.
 * Punctuation is ignored as a fallback, so "deepseekv41" finds "deepseek-v4.1".
 * Matches at the start of a word rank first; ties keep the original order.
 */
export function filterModels<T extends { id: string; name: string }>(
  models: T[],
  query: string
): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return models;

  const ranked: Array<{ model: T; score: number; index: number }> = [];
  models.forEach((model, index) => {
    const text = `${model.name} ${model.id}`.toLowerCase();
    const textCompact = compact(text);
    let score = 0;
    for (const word of words) {
      const quality = matchQuality(text, word);
      if (quality === 0) {
        const wordCompact = compact(word);
        if (!wordCompact || matchQuality(textCompact, wordCompact) === 0) return;
        continue;
      }
      if (quality === 2) score++;
    }
    ranked.push({ model, score, index });
  });

  return ranked.sort((a, b) => b.score - a.score || a.index - b.index).map((r) => r.model);
}
