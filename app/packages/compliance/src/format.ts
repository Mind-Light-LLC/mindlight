/**
 * Formatting and reading helpers shared by the evaluators.
 *
 * Kept together so the engine speaks with one voice: every dollar figure in
 * every finding rounds and separates the same way, and every list of offenders
 * names the same number of them before it starts counting.
 */

/** Whole dollars, grouped. Findings never show cents; nobody reads them. */
export const usd = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;

/** ISO calendar date, UTC. */
export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);

/** The long form a finding reads aloud in, e.g. "May 15, 2026". */
export const longDate = (d: Date): string =>
  d.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

/**
 * Names up to three offenders, then counts the rest. A finding that lists
 * twelve fund names is one nobody finishes reading, and the count is the part
 * that decides whether to act.
 */
export function namesOf(labels: string[]): string {
  if (labels.length <= 3) return labels.join(', ');
  return `${labels.slice(0, 3).join(', ')} and ${labels.length - 3} more`;
}

/**
 * A Json column counts as evidence only when it actually holds something. An
 * empty array and an empty object are what the database stores by default, so
 * treating either as substantiation would pass every unsupported charge.
 */
export function hasEvidence(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === 'object') return Object.keys(value).length > 0;
  return false;
}

/** Epoch ms for a nullable ISO string, or null when absent or unparseable. */
export function dayOf(value: string | null): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}
