const MAX_SEARCH_TOKENS = 8;

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function searchTokens(term: string): string[] {
  return normalizeText(term)
    .split(' ')
    .filter((token) => token.length > 0)
    .slice(0, MAX_SEARCH_TOKENS);
}
