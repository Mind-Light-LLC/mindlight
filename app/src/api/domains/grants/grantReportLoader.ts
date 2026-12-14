import type {
  GrantReportReads,
  GrantReportPage,
  ReportReadError,
  GrantReportGrant,
  GrantReportAllocation,
  GrantReportTransaction,
  GrantReportProgram,
  GrantReportOutcome,
} from './grantReportReads';

/** Independent requests have a fixed budget; reaching it is partial coverage. */
export const REPORT_MAX_PAGES = 20;
export type GrantReportReadStatus = 'complete' | 'partial' | 'failed';
type Source = 'allocations' | 'transactions' | 'programs' | 'outcomes';
interface Scope {
  nonprofitId: string;
  grantId: string;
}
export interface GrantReportReadReceipt {
  status: GrantReportReadStatus;
  rows: number;
  count: number | null;
  pages: number;
  error: ReportReadError | null;
}
export interface GrantReportDataset extends Scope {
  grant: GrantReportGrant;
  allocations: GrantReportAllocation[];
  transactions: GrantReportTransaction[];
  programs: GrantReportProgram[];
  outcomes: GrantReportOutcome[];
  allocationRead: GrantReportReadStatus;
  transactionRead: GrantReportReadStatus;
  programRead: GrantReportReadStatus;
  outcomeRead: GrantReportReadStatus;
}
export interface GrantReportLoadResult {
  status: GrantReportReadStatus | 'missing';
  data: GrantReportDataset | null;
  error: ReportReadError | null;
  reads: Partial<Record<Source, GrantReportReadReceipt>>;
  observation: { startedAt: string; finishedAt: string; consistency: 'independent-pages' };
}
type ScopedRow = { id: string; nonprofit_id: string };
const readError = (code: ReportReadError['code'], message: string): ReportReadError => ({
  code,
  message,
});
const incomplete = (message: string) => readError('incomplete', message);
const validId = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const isAwarded = (status: string | null): boolean => status?.trim().toLowerCase() === 'awarded';

async function readAll<T extends ScopedRow>(
  read: (nonprofitId: string, offset: number) => Promise<GrantReportPage<T>>,
  nonprofitId: string,
  pageSize: number,
): Promise<{ data: T[]; receipt: GrantReportReadReceipt }> {
  const data: T[] = [];
  const ids = new Set<string>();
  let count: number | null = null;
  let pages = 0;
  const finish = (status: GrantReportReadStatus, error: ReportReadError | null = null) => ({
    data,
    receipt: { status, rows: data.length, count, pages, error },
  });
  try {
    while (pages < REPORT_MAX_PAGES) {
      pages += 1;
      const page = await read(nonprofitId, data.length);
      if (page.error) return finish(data.length ? 'partial' : 'failed', page.error);
      if (
        !Array.isArray(page.data) ||
        page.data.length > pageSize ||
        page.data.some((row) => !row || !validId(row.id) || row.nonprofit_id !== nonprofitId) ||
        (page.count !== null && (!Number.isSafeInteger(page.count) || page.count < 0))
      ) {
        return finish(
          data.length ? 'partial' : 'failed',
          readError('invalid', 'A source page has invalid scope or fields.'),
        );
      }
      const changedCount = pages > 1 && count !== page.count;
      if (pages === 1) count = page.count;
      let duplicate = false;
      for (const row of page.data) {
        if (ids.has(row.id)) duplicate = true;
        ids.add(row.id);
      }
      data.push(...page.data);
      if (page.count === null)
        return finish('partial', incomplete('An exact source count was unavailable. Reload.'));
      if (changedCount)
        return finish('partial', incomplete('The source changed during loading. Reload.'));
      if (duplicate)
        return finish(
          'partial',
          incomplete('Repeated source identities make coverage uncertain. Reload.'),
        );
      if (data.length > page.count)
        return finish('partial', incomplete('Source rows exceed the reported count. Reload.'));
      if (data.length === page.count) return finish('complete');
      if (page.data.length === 0)
        return finish(
          'partial',
          incomplete('The source stopped before its full count was read. Reload.'),
        );
    }
    return finish(
      'partial',
      incomplete('The source exceeded the report page budget; its data is incomplete.'),
    );
  } catch {
    return finish(
      data.length ? 'partial' : 'failed',
      readError('failed', 'A source read failed. Reload the report.'),
    );
  }
}

/** Counted coverage across separate requests, never a shared point-in-time snapshot. */
export async function loadGrantReportSources(
  request: Scope,
  reads?: GrantReportReads,
): Promise<GrantReportLoadResult> {
  const scope = { nonprofitId: request?.nonprofitId, grantId: request?.grantId };
  const startedAt = new Date().toISOString();
  const result = (
    status: GrantReportLoadResult['status'],
    data: GrantReportDataset | null = null,
    error: ReportReadError | null = null,
    receipts: GrantReportLoadResult['reads'] = {},
  ): GrantReportLoadResult => ({
    status,
    data,
    error,
    reads: receipts,
    observation: {
      startedAt,
      finishedAt: new Date().toISOString(),
      consistency: 'independent-pages',
    },
  });
  if (!validId(scope.nonprofitId) || !validId(scope.grantId)) {
    return result(
      'failed',
      null,
      readError('invalid', 'Choose an organization and awarded grant.'),
    );
  }
  try {
    // eslint-disable-next-line no-restricted-syntax -- Load report-only validation without growing the shared API bundle.
    const { grantReportReadsApi, REPORT_PAGE_SIZE } = await import('./grantReportReads');
    const sourceReads = reads ?? grantReportReadsApi;
    const before = await sourceReads.authorize(scope.nonprofitId);
    if (before.error || !validId(before.data)) {
      return result(
        'failed',
        null,
        before.error ?? readError('unauthenticated', 'Report access was not verified.'),
      );
    }
    const finishAuthorized = async (
      status: GrantReportLoadResult['status'],
      data: GrantReportDataset | null = null,
      error: ReportReadError | null = null,
      receipts: GrantReportLoadResult['reads'] = {},
    ) => {
      const after = await sourceReads.authorize(scope.nonprofitId);
      if (after.error || after.data !== before.data) {
        return result(
          'failed',
          null,
          after.error ?? readError('forbidden', 'The session changed during loading. Reload.'),
        );
      }
      return result(status, data, error, receipts);
    };
    const grant = await sourceReads.grant(scope.nonprofitId, scope.grantId);
    if (grant.error) return result('failed', null, grant.error);
    if (grant.data === null) return await finishAuthorized('missing');
    if (grant.data.id !== scope.grantId || grant.data.nonprofit_id !== scope.nonprofitId) {
      return result(
        'failed',
        null,
        readError('invalid', 'The grant does not match the report scope.'),
      );
    }
    if (!isAwarded(grant.data.status)) {
      return await finishAuthorized(
        'failed',
        null,
        readError('invalid', 'This report can only be prepared for an awarded grant.'),
      );
    }
    const [allocations, transactions, programs, outcomes] = await Promise.all([
      readAll(sourceReads.allocations, scope.nonprofitId, REPORT_PAGE_SIZE),
      readAll(sourceReads.transactions, scope.nonprofitId, REPORT_PAGE_SIZE),
      readAll(sourceReads.programs, scope.nonprofitId, REPORT_PAGE_SIZE),
      readAll(sourceReads.outcomes, scope.nonprofitId, REPORT_PAGE_SIZE),
    ]);
    const receipts = {
      allocations: allocations.receipt,
      transactions: transactions.receipt,
      programs: programs.receipt,
      outcomes: outcomes.receipt,
    };
    const data: GrantReportDataset = {
      ...scope,
      grant: grant.data,
      allocations: allocations.data,
      transactions: transactions.data,
      programs: programs.data,
      outcomes: outcomes.data,
      allocationRead: allocations.receipt.status,
      transactionRead: transactions.receipt.status,
      programRead: programs.receipt.status,
      outcomeRead: outcomes.receipt.status,
    };
    const uncertain = Object.values(receipts).find((receipt) => receipt.status !== 'complete');
    return await finishAuthorized(
      uncertain ? 'partial' : 'complete',
      data,
      uncertain?.error ?? null,
      receipts,
    );
  } catch {
    return result('failed', null, readError('failed', 'The report could not be loaded. Reload.'));
  }
}
