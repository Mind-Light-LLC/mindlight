/**
 * @module features/artifacts/brand/documentSurface
 *
 * Two things a themed document needs that the theme itself is not: the CSS
 * custom properties a surface applies, and the masthead a board report is
 * recognisable by.
 *
 * THE THEME IS NOT STORED IN THE DOCUMENT. It resolves from the org at render
 * time, the way `OrgThemeProvider` does for a public profile, and the variable
 * names follow that precedent (`--org-*` there, `--doc-*` here, distinct because
 * a document can be rendered inside the workspace where both are live).
 *
 * The alternative, sealing the accent and the typefaces into the doc tree when
 * it is composed, was rejected: an org that rebrands would be left with a shelf
 * of board reports in the old identity and no way to refresh them short of
 * rewriting stored documents. Content in the tree, presentation from the org, is
 * also what keeps the citation marks the only thing in the document that carries
 * provenance.
 *
 * WHAT A MASTHEAD ACTUALLY CARRIES is not a design flourish. A board packet is a
 * governance record, and a director reading one six months later has to be able
 * to answer three questions from the top of page one: whose organisation, which
 * document, and which period. `IRS Form 990 Instructions` assumes the same three
 * on every schedule it describes. Everything else on a real masthead, the logo
 * and the rule in the org's colour, is identity rather than record.
 *
 * Pure. Emits plain data; no React, no ProseMirror.
 */

import type { DocumentTheme } from './documentTheme';

/** CSS custom properties a document surface sets, matching the `--org-*` precedent. */
export type DocumentThemeStyle = Record<string, string>;

export function documentThemeStyle(theme: DocumentTheme): DocumentThemeStyle {
  return {
    '--doc-accent': theme.accent,
    '--doc-accent-ink': theme.accentInk,
    '--doc-ground': theme.ground,
    '--doc-ink': theme.ink,
    '--doc-font-heading': theme.fontHeading,
    '--doc-font-body': theme.fontBody,
  };
}

/** The reporting window a packet covers. Both ends are inclusive dates. */
export interface ReportingPeriod {
  start: Date;
  end: Date;
}

export interface MastheadInput {
  theme: DocumentTheme;
  /** The template's title, e.g. "Board report". */
  documentTitle: string;
  period?: ReportingPeriod | null;
}

export interface MastheadModel {
  orgName: string;
  logoUrl: string | null;
  documentTitle: string;
  /** Human-readable period, or null when the document does not cover one. */
  periodLabel: string | null;
  accent: string;
  accentInk: string;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function isValidDate(d: unknown): d is Date {
  return d instanceof Date && !Number.isNaN(d.getTime());
}

/**
 * Format a reporting window the way a board packet states one.
 *
 * Uses UTC parts throughout. A period is a calendar fact about the
 * organisation's year, not an instant, and reading it in the viewer's local zone
 * is how a quarter that ends on 30 September renders as 29 September for a board
 * member reading in Los Angeles.
 *
 * Collapses the redundant half when both ends share a year, because "July 1 to
 * September 30, 2026" is how a person writes it and repeating the year reads as
 * generated text.
 */
export function formatReportingPeriod(period: ReportingPeriod): string | null {
  const { start, end } = period;
  if (!isValidDate(start) || !isValidDate(end)) return null;
  if (start.getTime() > end.getTime()) return null;

  const label = (d: Date, withYear: boolean): string =>
    `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${withYear ? `, ${d.getUTCFullYear()}` : ''}`;

  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  return `${label(start, !sameYear)} to ${label(end, true)}`;
}

export function mastheadModel(input: MastheadInput): MastheadModel {
  const { theme } = input;
  return {
    orgName: theme.orgName,
    logoUrl: theme.logoUrl,
    documentTitle: input.documentTitle,
    periodLabel: input.period ? formatReportingPeriod(input.period) : null,
    accent: theme.accent,
    accentInk: theme.accentInk,
  };
}
