/**
 * The Transparency block's model: what an organization publishes about where
 * its money goes, who it reaches, and the filings that back both.
 *
 * Every field here already existed on `nonprofits` and NOTHING IN THE PRODUCT
 * READ ANY OF THEM. `src/` referenced them only through the generated types
 * file. Four of them are already in the anonymous column grant and have been
 * since 2026-06-24, so the data was public-readable and simply never rendered.
 *
 * **Two columns are deliberately excluded, and this is the place that says
 * why.** `financial_grade` is commented in the database as "Auto-calculated
 * grade based on expense ratios (A+ to F)" and `transparency_tier` as
 * "AI-estimated transparency level". Both are OUR judgement of an organization,
 * not the organization's own disclosure. Printing a platform-assigned letter
 * grade on a nonprofit's own public profile is a product and legal decision
 * nobody has made, and it is not one a rendering layer gets to make by reading
 * a column that happens to be granted. If they are ever published it will be
 * with a stated methodology and an appeal path, not because they were nearby.
 *
 * **The percentages are stored as 0-100.** The editor writes them that way. A
 * triple written by an older enrichment pass as fractions (0.82 / 0.11 / 0.07)
 * is detected and scaled rather than rendered as "0.82% to programs", because
 * the failure mode of guessing wrong in that direction is a number that is
 * absurd on its face rather than one that quietly libels an organization.
 */

import { safeExternalHref } from '@lib/url/safeExternalHref';

export interface TransparencySplit {
  /** Share of spending, 0-100, already normalized. */
  program: number;
  admin: number;
  fundraising: number;
  /** True when the three do not add to 100 and the remainder is unaccounted. */
  hasRemainder: boolean;
  remainder: number;
}

export interface TransparencyDocument {
  id: string;
  label: string;
  url: string;
  /** One line telling a visitor what the document is. */
  note: string;
}

export interface TransparencyModel {
  split: TransparencySplit | null;
  annualRevenue: number | null;
  annualExpenses: number | null;
  peopleServed: number | null;
  /** "$50 buys a week of meals" — the unit an organization describes itself in. */
  impact: { item: string; cost: number } | null;
  documents: TransparencyDocument[];
  /** True when the organization has published none of it. The block renders nothing. */
  isEmpty: boolean;
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function httpUrl(value: unknown): string | null {
  return safeExternalHref(value) ?? null;
}

/**
 * Normalize the spending triple. Returns null unless at least one share is
 * present, because a split drawn from one number is a lie about the other two.
 */
export function resolveSpendingSplit(input: {
  program?: unknown;
  admin?: unknown;
  fundraising?: unknown;
}): TransparencySplit | null {
  const raw = [num(input.program), num(input.admin), num(input.fundraising)];
  if (raw.every((v) => v === null)) return null;

  let [program, admin, fundraising] = raw.map((v) => (v === null ? 0 : Math.max(0, v)));
  const total = program + admin + fundraising;
  // A triple that sums to about one was written as fractions. Scale it rather
  // than print "0.82% to programs".
  if (total > 0 && total <= 1.5) {
    program *= 100;
    admin *= 100;
    fundraising *= 100;
  }

  const sum = program + admin + fundraising;
  if (sum <= 0) return null;
  // Over 100 means the source is inconsistent. Rebase rather than draw a bar
  // that overflows its track.
  const scale = sum > 100 ? 100 / sum : 1;
  const out = {
    program: Math.round(program * scale * 10) / 10,
    admin: Math.round(admin * scale * 10) / 10,
    fundraising: Math.round(fundraising * scale * 10) / 10,
  };
  const accounted = out.program + out.admin + out.fundraising;
  const remainder = Math.round(Math.max(0, 100 - accounted) * 10) / 10;
  return { ...out, hasRemainder: remainder >= 0.5, remainder };
}

/** Which published documents an organization actually has, in the order to show them. */
export function resolveTransparencyDocuments(rec: Record<string, unknown>): TransparencyDocument[] {
  const candidates: Array<{ id: string; label: string; note: string; url: string | null }> = [
    {
      id: 'form990',
      label: 'Form 990',
      note: 'The annual return every US public charity files, in full.',
      url: httpUrl(rec.tax_form_990_url) ?? httpUrl(rec.compliance_990_url),
    },
    {
      id: 'annual_report',
      label: 'Annual report',
      note: 'The year in their own words.',
      url: httpUrl(rec.annual_report_url),
    },
    {
      id: 'guidestar',
      label: 'Candid profile',
      note: 'Their listing on the independent nonprofit registry.',
      url: httpUrl(rec.guidestar_url),
    },
    {
      id: 'nccs',
      label: 'NCCS record',
      note: 'The National Center for Charitable Statistics record.',
      url: httpUrl(rec.nccs_url),
    },
  ];
  return candidates
    .filter((c): c is typeof c & { url: string } => c.url !== null)
    .map(({ id, label, note, url }) => ({ id, label, note, url }));
}

/** Build the whole block from a nonprofit record (public fetch or workspace draft). */
export function resolveTransparency(rec: Record<string, unknown>): TransparencyModel {
  const split = resolveSpendingSplit({
    program: rec.program_expense_percent,
    admin: rec.admin_expense_percent,
    fundraising: rec.fundraising_expense_percent,
  });
  const annualRevenue = num(rec.annual_revenue) ?? num(rec.revenue);
  const annualExpenses = num(rec.annual_expenses) ?? num(rec.expenses);
  const peopleServed = num(rec.people_served_annually);
  const impactItem = str(rec.impact_item_name);
  const impactCost = num(rec.impact_item_cost);
  const documents = resolveTransparencyDocuments(rec);

  const isEmpty =
    split === null &&
    annualRevenue === null &&
    annualExpenses === null &&
    peopleServed === null &&
    documents.length === 0 &&
    !(impactItem && impactCost);

  return {
    split,
    annualRevenue,
    annualExpenses,
    peopleServed,
    impact: impactItem && impactCost ? { item: impactItem, cost: impactCost } : null,
    documents,
    isEmpty,
  };
}
