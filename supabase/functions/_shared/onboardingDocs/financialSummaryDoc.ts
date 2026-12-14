/**
 * Financial Summary document builder (Wave 2 concierge onboarding).
 *
 * Turns the enriched IRS Form 990 fields on the `nonprofits` row (populated by
 * the nonprofit-api `enrich` action) into a concise Markdown brief that lands in
 * the org's Files and in Phil's knowledge corpus.
 *
 * HONESTY CONTRACT:
 *   - Every field is optional. A field with no public value is OMITTED, never
 *     printed as a placeholder or a guessed number.
 *   - `buildFinancialSummaryDoc` returns `null` when there is no financial
 *     signal at all, so the caller stores nothing rather than an empty shell.
 *   - Numbers are formatted, never fabricated. The 990 link is only rendered
 *     when a real URL is present.
 *   - Explicitly frames figures as coming from IRS Form 990 (a public tax filing
 *     under IRS rules rather than GAAP, running one to two years behind and not
 *     audited financial statements) and directs funder-facing questions to
 *     audited financials, books (QuickBooks Online), or a board-approved budget.
 *
 * Pure and unit-tested. No `any`. No em dashes.
 */

import { type BuiltDoc, formatPercent, formatUsd, trimOrNull } from './format.ts';

/**
 * The enriched financial fields this builder reads. All optional / nullable so
 * the caller can pass the raw `nonprofits` row through. Mirrors the columns the
 * `enrich` action writes plus the public 990 link columns.
 */
export interface FinancialSummaryInput {
  name?: string | null;
  city?: string | null;
  state?: string | null;
  category?: string | null;
  ntee_code?: string | null;
  irs_subsection?: string | null;
  fiscal_year?: number | null;
  annual_revenue?: number | null;
  annual_expenses?: number | null;
  total_assets?: number | null;
  total_liabilities?: number | null;
  net_assets?: number | null;
  revenue_growth_percent?: number | null;
  program_expense_percent?: number | null;
  admin_expense_percent?: number | null;
  fundraising_expense_percent?: number | null;
  /** Public IRS Form 990 filing URL, if known. */
  tax_form_990_url?: string | null;
  /** Fallback public 990 / compliance document URL. */
  compliance_990_url?: string | null;
}

/** Remove any em dash character so neither title nor body ever emits one. */
function withoutEmDash(value: string): string {
  return value
    .replace(/\s*\u2014\s*/g, ', ')
    .replace(/\s+,/g, ',')
    .trim();
}

/** Trim and sanitize optional text, returning null when blank. */
function cleanText(value: string | null | undefined): string | null {
  const trimmed = trimOrNull(value);
  if (!trimmed) return null;
  const cleaned = withoutEmDash(trimmed);
  return cleaned.length > 0 ? cleaned : null;
}

/** A `- Label: value` bullet, dropped when `value` is null. */
function bullet(label: string, value: string | null): string | null {
  return value ? `- ${label}: ${value}` : null;
}

/**
 * Build the Financial Summary Markdown, or `null` when the org has no financial
 * signal worth a document (no money figures, no 990 link, no classification).
 */
export function buildFinancialSummaryDoc(input: FinancialSummaryInput): BuiltDoc | null {
  const orgName = cleanText(input.name) ?? 'This organization';
  const url990 = trimOrNull(input.tax_form_990_url) ?? trimOrNull(input.compliance_990_url);

  const moneyLines = [
    bullet('Total revenue', formatUsd(input.annual_revenue)),
    bullet('Total expenses', formatUsd(input.annual_expenses)),
    bullet('Total assets', formatUsd(input.total_assets)),
    bullet('Total liabilities', formatUsd(input.total_liabilities)),
    bullet('Net assets', formatUsd(input.net_assets)),
    bullet('Year over year revenue change', formatPercent(input.revenue_growth_percent)),
  ].filter((line): line is string => line !== null);

  const breakdownLines = [
    bullet('Program spending', formatPercent(input.program_expense_percent)),
    bullet('Administrative', formatPercent(input.admin_expense_percent)),
    bullet('Fundraising', formatPercent(input.fundraising_expense_percent)),
  ].filter((line): line is string => line !== null);

  const classificationLines = [
    bullet('Category', cleanText(input.category)),
    bullet('NTEE code', cleanText(input.ntee_code)),
    bullet('IRS subsection', cleanText(input.irs_subsection)),
  ].filter((line): line is string => line !== null);

  // Meaningful only when there is at least one money figure, a 990 link, or a
  // classification hint. Otherwise there is nothing honest to say.
  if (moneyLines.length === 0 && !url990 && classificationLines.length === 0) {
    return null;
  }

  const title = withoutEmDash(`Financial Summary: ${orgName}`);
  const lines: string[] = [`# ${title}`, ''];

  const fiscalYear =
    typeof input.fiscal_year === 'number' && Number.isFinite(input.fiscal_year)
      ? String(input.fiscal_year)
      : null;
  const taxYearClause = fiscalYear ? ` for tax year ${fiscalYear}` : '';
  lines.push(
    `> Source provenance: Figures in this summary come from the public IRS Form 990 tax filing${taxYearClause} (via IRS / ProPublica), a public tax filing that follows IRS tax reporting rules rather than GAAP, runs one to two years behind current operations, and is not audited financial statements. For funder-facing financial questions, grant budgets, and financial narratives, rely on the organization's latest audited financial statements, live books (QuickBooks Online), or the board-approved budget rather than Form 990 figures.`,
    '',
  );
  if (fiscalYear) {
    lines.push(
      `Figures below reflect the public IRS Form 990 tax filing for fiscal year ${fiscalYear}.`,
      '',
    );
  }

  if (moneyLines.length > 0) {
    lines.push('## Financials', ...moneyLines, '');
  }
  if (breakdownLines.length > 0) {
    lines.push('## Expense breakdown', ...breakdownLines, '');
  }
  if (classificationLines.length > 0) {
    lines.push('## Classification', ...classificationLines, '');
  }

  lines.push('## Source');
  lines.push(
    `Figures are drawn from the organization's public IRS Form 990 filing${taxYearClause} (via IRS / ProPublica), which is a public tax return rather than audited financial statements. Direct funder-facing budget and financial questions to the latest audited financials, books (QuickBooks Online), or board-approved budget.`,
  );
  if (url990) {
    lines.push('', `[View the public 990 filing](${url990})`);
  }
  lines.push('');
  lines.push(
    '_Generated by Mind Light during onboarding from public IRS / ProPublica data. Fields with no public data are omitted._',
  );

  return { title, markdown: `${withoutEmDash(lines.join('\n')).trim()}\n` };
}
