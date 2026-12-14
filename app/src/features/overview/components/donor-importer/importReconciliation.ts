/**
 * What this import will do, stated as a balance the org can check.
 *
 * A count of accepted rows is not reconciliation. Reconciliation is the claim
 * that every row in the file was accounted for: written, deliberately dropped,
 * or collapsed into another row, and that the money adds up across that split.
 * Without it "imported 207 gifts" from a 214 row file is a number nobody can
 * act on, because the seven are not named.
 *
 * The shape here is deliberately the `integration_sync_runs` column set
 * (`source_fields`, `mapped_fields`, `source_totals`, `canonical_totals`,
 * `reconciliation`, `warnings`, `drift_signals`). A CSV upload is a sync run
 * whose connector happens to be a person with a file, and giving it the same
 * record as a Salesforce sync is what lets one reconciliation view serve both.
 * Persisting it needs a row in that table, which needs the migration this cell
 * does not carry; see the note in the cell's ledger entry. Building the record
 * is separable from writing it, and this is the half that is pure. Row numbers
 * are the spreadsheet's (header = row 1), so a person can find the row.
 *
 * Pure. No network, no clock, no randomness.
 */

import type { ImportPlan, NotImportedReason } from './importPlan';
import type { MappingProposal } from './mappingEngine';
import { MAPPING_FIELDS } from './mappingFields';

export const MAPPING_VERSION = 'csv-donor-v2';

export type IssueKind =
  | NotImportedReason
  | 'date_order'
  | 'column_gap'
  | 'entered_more_than_once'
  | 'duplicate_gift_id'
  | 'unmapped_column'
  | 'low_confidence_binding'
  | 'refused_binding';

/** Where the review shows an issue. */
export type IssueGroup = 'not_imported' | 'reading' | 'gaps' | 'flags' | 'mapping';

export interface ImportIssue {
  kind: IssueKind;
  group: IssueGroup;
  /** One sentence a fundraiser can act on. */
  message: string;
  /** How many rows, columns or donors this covers. */
  count: number;
  /** Spreadsheet row numbers, capped, when the issue is row-level. */
  exampleRows?: number[];
  /** Every spreadsheet row number the issue covers. */
  rows?: number[];
}

export interface ImportReconciliation {
  mapping_version: string;
  source_fields: { header: string; shape: string; fill_rate: number; mapped_to: string | null }[];
  mapped_fields: { field: string; header: string; confidence: number }[];
  source_totals: { rows: number; blank_rows: number; columns: number; columns_mapped: number };
  canonical_totals: { donors: number; gifts: number; amount: number };
  reconciliation: {
    rows_in_file: number;
    blank_rows: number;
    rows_to_write: number;
    rows_not_imported: number;
    /** rows_to_write + rows_not_imported === rows_in_file. False is a bug in the plan. */
    balanced: boolean;
    amount_in_file: number;
    amount_to_write: number;
    amount_not_imported: number;
    /** Rows whose amount could not be read, so it is in no total. */
    unreadable_amounts: number;
    amounts_balanced: boolean;
  };
  warnings: ImportIssue[];
  drift_signals: { unmapped_columns: number; low_confidence_bindings: number; refusals: number };
}

const EXAMPLE_CAP = 5;

const money = (value: number) => Math.round(value * 100) / 100;

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

const NOT_IMPORTED_TEXT: Record<NotImportedReason, (n: number) => string> = {
  totals_row: (n) => `${plural(n, 'row looks', 'rows look')} like a totals row.`,
  no_donor: (n) => `${plural(n, 'row has', 'rows have')} no name, email or donor ID.`,
  no_amount: (n) => `${plural(n, 'row has', 'rows have')} no gift amount.`,
  unreadable_amount: (n) =>
    `${plural(n, 'row has an amount', 'rows have amounts')} that can't be read.`,
  refund_or_adjustment: (n) =>
    `${plural(n, 'row has', 'rows have')} a negative amount: a refund or adjustment, not a gift.`,
  zero_amount: (n) => `${plural(n, 'row has', 'rows have')} a zero amount.`,
  no_gift_date: (n) => `${plural(n, 'gift has', 'gifts have')} no gift date.`,
  unreadable_gift_date: (n) =>
    `${plural(n, 'gift has a date', 'gifts have dates')} that can't be read.`,
  pledge: (n) =>
    `${plural(n, 'row is a pledge', 'rows are pledges')}: a promise, not money received.`,
  soft_credit: (n) =>
    `${plural(n, 'row is a soft credit', 'rows are soft credits')}, not money from that donor.`,
  in_kind: (n) =>
    `${plural(n, 'row is an in-kind gift', 'rows are in-kind gifts')}, which needs a category and a valuation.`,
  other_income: (n) => `${plural(n, 'row is', 'rows are')} other income, not a gift.`,
};

const REASON_ORDER = Object.keys(NOT_IMPORTED_TEXT) as NotImportedReason[];

function rowIssue(
  kind: IssueKind,
  group: IssueGroup,
  rows: readonly number[],
  message: string,
): ImportIssue | null {
  if (rows.length === 0) return null;
  return {
    kind,
    group,
    message,
    count: rows.length,
    exampleRows: rows.slice(0, EXAMPLE_CAP),
    rows: [...rows],
  };
}

/**
 * A mapped `source_gift_id` is supposed to be unique in the source. When an
 * export repeats one, the two rows share an `external_id` and the upsert keeps
 * only one gift. That is silent money loss, worth a warning before the write.
 */
function duplicateGiftIdRows(plan: ImportPlan): number[] {
  const seen = new Set<string>();
  const collided: number[] = [];
  plan.payloads.forEach((payload, index) => {
    if (!payload.source_gift_id) return;
    if (seen.has(payload.external_id)) collided.push(plan.writableRows[index].rowNumber);
    else seen.add(payload.external_id);
  });
  return collided;
}

function notImportedIssues(plan: ImportPlan): (ImportIssue | null)[] {
  return REASON_ORDER.map((reason) => {
    const rows = plan.notImported
      .filter((row) => row.reasons.includes(reason))
      .map((row) => row.rowNumber);
    return rowIssue(
      reason,
      'not_imported',
      rows,
      `${NOT_IMPORTED_TEXT[reason](rows.length)} Not imported.`,
    );
  });
}

function readingIssues(plan: ImportPlan, mapping: MappingProposal['mapping']): ImportIssue[] {
  const issues: ImportIssue[] = [];
  for (const [field, evidence] of Object.entries(plan.dateOrders)) {
    if (!evidence || !evidence.slashed) continue;
    const header = mapping[field as keyof typeof mapping];
    let message = '';
    if (evidence.conflicting) {
      message = `Dates in "${header}" mix day/month and month/day, so dates like 03/04/2024 can't be read with certainty.`;
    } else if (evidence.order === 'dmy') {
      message = `Dates in "${header}" are day/month/year (a day over 12 proves it), and are read that way.`;
    } else if (!evidence.certain) {
      message = `Dates in "${header}" are read as month/day/year, the US order.`;
    }
    if (message) issues.push({ kind: 'date_order', group: 'reading', message, count: 1 });
  }
  return issues;
}

function gapIssues(plan: ImportPlan): (ImportIssue | null)[] {
  const labels = new Map(MAPPING_FIELDS.map((field) => [field.key, field.label]));
  return plan.gaps.flatMap((gap) => {
    const label = `${labels.get(gap.field) ?? gap.field} ("${gap.header}")`;
    return [
      rowIssue(
        'column_gap',
        'gaps',
        gap.emptyRows,
        `${label} is empty on ${plural(gap.emptyRows.length, 'row', 'rows')}; saved blank.`,
      ),
      rowIssue(
        'column_gap',
        'gaps',
        gap.unreadableRows,
        `${label} can't be read on ${plural(gap.unreadableRows.length, 'row', 'rows')}; saved blank.`,
      ),
    ];
  });
}

function flagIssues(plan: ImportPlan): ImportIssue | null {
  const entered = plan.donors.filter((donor) => donor.constituentIds.length > 1);
  const rows = entered
    .flatMap((donor) => donor.rowIndexes.map((i) => plan.writableRows[i].rowNumber))
    .sort((a, b) => a - b);
  return rowIssue(
    'entered_more_than_once',
    'flags',
    rows,
    `${plural(entered.length, 'donor appears', 'donors appear')} under more than one donor ID with a shared email. Each is imported as one donor holding every ID.`,
  );
}

function mappingIssues(proposal: MappingProposal): ImportIssue[] {
  const issues: ImportIssue[] = [];
  const unmapped = proposal.unmappedHeaders;
  if (unmapped.length > 0) {
    issues.push({
      kind: 'unmapped_column',
      group: 'mapping',
      count: unmapped.length,
      message: `${plural(unmapped.length, 'column carries', 'columns carry')} data that is not being imported: ${unmapped.map((p) => p.header).join(', ')}.`,
    });
  }
  if (proposal.needsReview.length > 0) {
    issues.push({
      kind: 'low_confidence_binding',
      group: 'mapping',
      count: proposal.needsReview.length,
      message: `${plural(proposal.needsReview.length, 'column was', 'columns were')} matched with low confidence. Check ${proposal.needsReview.map((b) => b.label).join(', ')}.`,
    });
  }
  for (const refusal of proposal.refusals) {
    issues.push({
      kind: 'refused_binding',
      group: 'mapping',
      count: 1,
      message: `${refusal.header} was not used for ${refusal.label}. ${refusal.reason}`,
    });
  }
  return issues;
}

export function buildReconciliation(
  plan: ImportPlan,
  proposal: MappingProposal,
): ImportReconciliation {
  const mappedHeaderToField = new Map(proposal.bindings.map((b) => [b.header, b.field]));
  const amountToWrite = money(plan.payloads.reduce((sum, p) => sum + p.amount, 0));
  const amountNotImported = money(
    plan.notImported.reduce((sum, row) => sum + (row.amount ?? 0), 0),
  );
  const amountInFile = money(
    plan.allRows.reduce(
      (sum, row) => sum + (row.readings.amount.kind === 'ok' ? row.readings.amount.value : 0),
      0,
    ),
  );
  const duplicateIds = duplicateGiftIdRows(plan);

  const warnings = [
    ...notImportedIssues(plan),
    rowIssue(
      'duplicate_gift_id',
      'not_imported',
      duplicateIds,
      `${plural(duplicateIds.length, 'row repeats a Gift ID', 'rows repeat a Gift ID')} already used in this file and will overwrite the earlier gift instead of adding to it.`,
    ),
    ...readingIssues(plan, proposal.mapping),
    ...gapIssues(plan),
    flagIssues(plan),
    ...mappingIssues(proposal),
  ].filter((issue): issue is ImportIssue => issue !== null);

  const rowsInFile = plan.allRows.length;
  const rowsToWrite = plan.payloads.length;
  const rowsNotImported = plan.notImported.length;

  return {
    mapping_version: MAPPING_VERSION,
    source_fields: proposal.unmappedHeaders
      .map((p) => ({
        header: p.header,
        shape: p.shape,
        fill_rate: Number(p.fillRate.toFixed(3)),
        mapped_to: null as string | null,
      }))
      .concat(
        proposal.bindings.map((b) => ({
          header: b.header,
          shape: b.profile.shape,
          fill_rate: Number(b.profile.fillRate.toFixed(3)),
          mapped_to: mappedHeaderToField.get(b.header) ?? null,
        })),
      ),
    mapped_fields: proposal.bindings.map((b) => ({
      field: b.field,
      header: b.header,
      confidence: b.confidence,
    })),
    source_totals: {
      rows: rowsInFile,
      blank_rows: plan.blankRowNumbers.length,
      columns: proposal.bindings.length + proposal.unmappedHeaders.length,
      columns_mapped: proposal.bindings.length,
    },
    canonical_totals: { donors: plan.donors.length, gifts: rowsToWrite, amount: amountToWrite },
    reconciliation: {
      rows_in_file: rowsInFile,
      blank_rows: plan.blankRowNumbers.length,
      rows_to_write: rowsToWrite,
      rows_not_imported: rowsNotImported,
      balanced: rowsToWrite + rowsNotImported === rowsInFile,
      amount_in_file: amountInFile,
      amount_to_write: amountToWrite,
      amount_not_imported: amountNotImported,
      unreadable_amounts: plan.allRows.filter((row) => row.readings.amount.kind === 'unreadable')
        .length,
      amounts_balanced: Math.abs(amountInFile - (amountToWrite + amountNotImported)) < 0.005,
    },
    warnings,
    drift_signals: {
      unmapped_columns: proposal.unmappedHeaders.length,
      low_confidence_bindings: proposal.needsReview.length,
      refusals: proposal.refusals.length,
    },
  };
}
