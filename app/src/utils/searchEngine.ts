/**
 * Search Engine Utilities — fuzzy matching and semantic term expansion.
 */

/**
 * Compute a fuzzy-match score between two strings (0–100).
 * Uses Levenshtein-distance normalized by the longer string length.
 *
 * @param {string|null} a
 * @param {string|null} b
 * @returns {number} Score from 0 (no match) to 100 (exact match).
 */
export const getFuzzyScore = (a, b) => {
  if (!a || !b) return 0;

  const strA = String(a).toLowerCase();
  const strB = String(b).toLowerCase();

  if (strA.length === 0 || strB.length === 0) return 0;
  if (strA === strB) return 100;

  const maxLen = Math.max(strA.length, strB.length);
  const distance = levenshtein(strA, strB);

  return Math.round(((maxLen - distance) / maxLen) * 100);
};

/**
 * Levenshtein distance between two strings.
 */
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1, // deletion
        dp[i][j - 1] + 1, // insertion
        dp[i - 1][j - 1] + cost, // substitution
      );
    }
  }

  return dp[m][n];
}

/**
 * Expand search tokens using a semantic map.
 *
 * @param {string[]} tokens       - Original search tokens.
 * @param {Object}   semanticMap  - Map of token → [synonym1, synonym2, …].
 * @returns {string[]} Expanded (and deduplicated) token list.
 */
export const expandSearchTerms = (
  tokens: string[],
  semanticMap: Record<string, readonly string[] | string[]> = {},
): string[] => {
  if (!tokens || tokens.length === 0) return [];

  const expanded = new Set<string>();

  for (const token of tokens) {
    expanded.add(token);
    const key = token.toLowerCase();
    const synonyms = semanticMap[key];
    if (synonyms) {
      synonyms.forEach((s) => expanded.add(s));
    }
  }

  return [...expanded];
};
