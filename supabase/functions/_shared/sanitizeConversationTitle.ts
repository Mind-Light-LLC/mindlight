/**
 * Gemini / Gemma often returns chain-of-thought before a short title. This extracts
 * one plausible title line for thread labels. Keep in sync with
 * `src/features/phil/utils/sanitizeAiConversationTitle.ts`.
 */

const stripQuotes = (s: string): string =>
  s
    .replace(/^[\s`"'「『]+/, '')
    .replace(/[`"'」』]+\s*$/, '')
    .trim();

/** Gemini often prefixes titles with deliberation labels despite "title only" instructions. */
const stripModelTitleLeadIn = (s: string): string =>
  s
    .replace(/^(final\s+(choice|answer|title))\s*:\s*/i, '')
    .replace(/^(selected\s+title|chosen\s+title)\s*:\s*/i, '')
    .replace(/^title\s*:\s*/i, '')
    .trim();

const isJunkLine = (line: string): boolean => {
  if (line.length > 96) return true;
  if (/^(user|assistant)\s*message\s*:/i.test(line)) return true;
  if (/^assistant\s+response\s*:/i.test(line)) return true;
  if (/^(goal|constraint|subject|core\s*content|input\s*data)\s*:/i.test(line)) return true;
  if (/return only\b/i.test(line)) return true;
  if (/chatgpt-?style/i.test(line)) return true;
  if (/^\s*[\*\-•]\s/.test(line)) return true;
  if (/^\d+[\.)]\s/.test(line)) return true;
  if (/max\s+5\s*[–-]\s*7\s+words/i.test(line)) return true;
  if (/\bonly\s+the\s+title\b/i.test(line)) return true;
  return false;
};

/** Heuristic: blob is almost certainly leaked scaffold, not a human title. */
export function conversationTitleLooksLikePromptLeak(raw: string): boolean {
  const t = raw.replace(/\r\n/g, '\n').trim();
  if (t.length < 80) return false;
  if (/\b(user\s+message|assistant\s+response|input\s+data|prompt\s+instructions)\b/i.test(t))
    return true;
  const lines = t.split('\n').filter((l) => l.trim().length > 0);
  return lines.length >= 5;
}

/**
 * Returns a single-line title or null if extraction fails.
 */
export function sanitizeGeneratedConversationTitle(raw: string): string | null {
  const t = raw.replace(/\r\n/g, '\n').trim();
  if (!t) return null;

  const lines = t
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return null;

  for (let i = lines.length - 1; i >= 0; i--) {
    const L = stripModelTitleLeadIn(stripQuotes(lines[i]));
    if (!L || isJunkLine(L)) continue;
    if (L.length < 2 || L.length > 88) continue;
    return L;
  }

  for (const line of lines) {
    const L = stripModelTitleLeadIn(stripQuotes(line));
    if (!L || isJunkLine(L)) continue;
    if (L.length >= 2 && L.length <= 88) return L;
  }

  return null;
}
