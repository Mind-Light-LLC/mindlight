/**
 * Shared shapes + formatters for the concierge onboarding documents (Wave 2).
 *
 * Pure, dependency-free, and unit-tested. The two document builders
 * (`financialSummaryDoc.ts`, `programsOverviewDoc.ts`) turn enriched org data
 * into Markdown that lands in the org's Files and Phil's knowledge corpus.
 *
 * Honesty rule (enforced by the builders): a field with no public value is
 * OMITTED. These formatters return `null` for an absent / non-finite value so a
 * builder can drop the line entirely rather than print a placeholder.
 *
 * No `any`. No em dashes.
 */

/** A built Markdown document ready to store in Files and index into the corpus. */
export interface BuiltDoc {
  /** Human title: `workspace_files.title` and the Phil citation label. */
  title: string;
  /** Full Markdown body. */
  markdown: string;
}

/**
 * Format a whole-dollar USD amount, e.g. `1234567` -> `"$1,234,567"`.
 * Returns `null` for a null / undefined / non-finite input so the caller omits
 * the line rather than inventing a number.
 */
export function formatUsd(value: number | null | undefined): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${abs}`;
}

/**
 * Format a percentage number, e.g. `12.5` -> `"12.5%"`. One decimal place.
 * Returns `null` for a null / undefined / non-finite input.
 */
export function formatPercent(value: number | null | undefined): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const rounded = Math.round(value * 10) / 10;
  return `${rounded}%`;
}

/** Trim a nullable string; return `null` when empty. */
export function trimOrNull(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Slugify a title into a safe storage filename stem, e.g.
 * `"Financial Summary — Acme"` -> `"financial-summary-acme"`.
 * Always returns a non-empty stem.
 */
export function slugifyDocName(value: string): string {
  const base = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return base || 'document';
}
