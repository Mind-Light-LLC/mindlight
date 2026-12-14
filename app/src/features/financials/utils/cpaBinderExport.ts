/**
 * RFC-4180 CSV CPA Audit Binder generator.
 * Produces one downloadable working paper containing connected sources,
 * all 4 mathematical balance invariants, Form 990 Part IX functional split,
 * and deduplicated GL detail with receipt provenance.
 */
import type { BooksBalanceSummary } from './booksBalanceEngine';

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function csvCell(value: unknown): string {
  const raw = String(value ?? '');
  if (/[",\n\r]/.test(raw)) return `"${raw.replace(/"/g, '""')}"`;
  return raw;
}

export function buildCpaBinderCsv(summary: BooksBalanceSummary, orgName = 'Organization'): string {
  const lines: string[] = [];
  lines.push(
    [
      'Section',
      'Metric / Date',
      'Account / Vendor',
      'Program / Fund',
      'Function',
      'Amount / Status',
      'Receipt / Proof',
    ]
      .map(csvCell)
      .join(','),
  );
  lines.push(
    [
      'Summary',
      orgName,
      'Connected Sources',
      summary.connectedSources.join(' + ') || 'None',
      '',
      summary.cpaReady
        ? 'CPA Ready'
        : `${summary.passingCount}/${summary.totalChecks} checks passing`,
      '',
    ]
      .map(csvCell)
      .join(','),
  );
  for (const inv of summary.invariants) {
    lines.push(
      ['Balance Check', inv.label, inv.metric, '', '', inv.status.toUpperCase(), inv.detail]
        .map(csvCell)
        .join(','),
    );
  }
  lines.push(
    [
      'Form 990 Part IX',
      'Program Expenses',
      '',
      '',
      'program',
      summary.functional.program.toFixed(2),
      `${summary.functional.coveragePct}% tagged coverage`,
    ]
      .map(csvCell)
      .join(','),
  );
  lines.push(
    [
      'Form 990 Part IX',
      'Management & General',
      '',
      '',
      'management',
      summary.functional.management.toFixed(2),
      '',
    ]
      .map(csvCell)
      .join(','),
  );
  lines.push(
    [
      'Form 990 Part IX',
      'Fundraising',
      '',
      '',
      'fundraising',
      summary.functional.fundraising.toFixed(2),
      '',
    ]
      .map(csvCell)
      .join(','),
  );
  for (const txn of summary.overlap.deduplicatedTransactions) {
    lines.push(
      [
        'GL Detail',
        txn.transaction_date ?? '',
        txn.vendor_name || txn.description || '',
        txn.program_area || txn.fund_type || 'unrestricted',
        txn.function_type || 'uncoded',
        num(txn.amount).toFixed(2),
        txn.receipt_url || txn.source || '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return lines.join('\n');
}
