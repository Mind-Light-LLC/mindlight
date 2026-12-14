/**
 * Heuristic: when to spend a Candid News API call (trial quota).
 * Explicit flag `candidIncludeNews` on sourceContext always wins.
 */
export function shouldRunCandidNewsPrefetch(params: {
  prompt: string;
  candidIncludeNews?: boolean;
}): boolean {
  if (params.candidIncludeNews === true) return true;
  const t = String(params.prompt || '')
    .trim()
    .toLowerCase();
  if (!t) return false;

  const patterns: RegExp[] = [
    /\b(news|headlines?|press release|media coverage|in the news|covered in)\b/,
    /\b(prospect|prospecting|landscape|rfp|funding opportunity|grantmaker|foundation)\b/,
    /\b(due diligence|advisory|reputation|scrutiny|investigation)\b/,
    /\b(what('s| is) happening|developments|announcements|recent updates)\b/,
    /\b(philanthropy today|social sector|nonprofit sector).*\b(update|news|trend)\b/,
  ];

  return patterns.some((p) => p.test(t));
}
