import { z } from 'zod';
import api from '@api/client';
import { financialsApi } from '../financials';

export const REPORT_PAGE_SIZE = 500;
const sourceCapabilities = [
  'feature:financial_command_center',
  'feature:grant_orchestrator',
  'feature:impact_crm',
];
const identity = { id: z.string().min(1), nonprofit_id: z.string().min(1) };
const nullableText = z.string().nullable();
const nullableNumber = z.number().finite().nullable();
const reportGrantShape = {
  ...identity,
  title: nullableText,
  grant_name: nullableText,
  funder_name: nullableText,
  project_period_start: nullableText,
  project_period_end: nullableText,
  amount_awarded: nullableNumber,
};
// Status establishes eligibility while sources load. It is not report data to persist as a claim.
const grantShape = { ...reportGrantShape, status: nullableText };
const allocationShape = {
  ...identity,
  grant_id: z.string(),
  program_id: nullableText,
  allocated_amount: z.number().finite(),
  status: z.string(),
  time_window_start: nullableText,
  time_window_end: nullableText,
};
const transactionShape = {
  ...identity,
  grant_id: nullableText,
  allocation_id: nullableText,
  program_id: nullableText,
  transaction_date: nullableText,
  amount: nullableNumber,
  transaction_type: nullableText,
};
const programShape = { ...identity, name: z.string() };
const outcomeShape = {
  ...identity,
  program_id: nullableText,
  metric_name: z.string(),
  metric_target: nullableNumber,
  metric_achieved: nullableNumber,
  metric_unit: nullableText,
  measurement_period: nullableText,
  source_attribution: z.string(),
  notes: nullableText,
};
type Shape = Record<string, z.ZodType>;
type Parsed<S extends Shape> = Required<z.infer<z.ZodObject<S>>>;
export type GrantReportGrant = Omit<Parsed<typeof reportGrantShape>, 'amount_awarded'> & {
  amount_awarded?: number | null;
};
export type GrantReportEligibleGrant = Omit<Parsed<typeof grantShape>, 'amount_awarded'> & {
  amount_awarded?: number | null;
};
export type GrantReportAllocation = Parsed<typeof allocationShape>;
export type GrantReportTransaction = Parsed<typeof transactionShape>;
export type GrantReportProgram = Parsed<typeof programShape>;
export type GrantReportOutcome = Parsed<typeof outcomeShape>;

export interface ReportReadError {
  code: 'unauthenticated' | 'forbidden' | 'failed' | 'invalid' | 'incomplete';
  message: string;
}
export interface GrantReportResult<T> {
  data: T | null;
  error: ReportReadError | null;
}
export interface GrantReportPage<T> extends GrantReportResult<T[]> {
  count: number | null;
}
export interface GrantReportReads {
  authorize(nonprofitId: string): Promise<GrantReportResult<string>>;
  grant(nonprofitId: string, grantId: string): Promise<GrantReportResult<GrantReportEligibleGrant>>;
  allocations(nonprofitId: string, offset: number): Promise<GrantReportPage<GrantReportAllocation>>;
  transactions(
    nonprofitId: string,
    offset: number,
  ): Promise<GrantReportPage<GrantReportTransaction>>;
  programs(nonprofitId: string, offset: number): Promise<GrantReportPage<GrantReportProgram>>;
  outcomes(nonprofitId: string, offset: number): Promise<GrantReportPage<GrantReportOutcome>>;
}

function failure(
  code: ReportReadError['code'],
  message: string,
): { data: null; error: ReportReadError } {
  return { data: null, error: { code, message } };
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function validId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

async function authorize(nonprofitId: string): Promise<GrantReportResult<string>> {
  if (!validId(nonprofitId)) return failure('invalid', 'Choose an organization for this report.');
  try {
    const auth = await api.supabase.auth.getUser();
    if (auth.error) return failure('failed', 'Your session could not be verified. Sign in again.');
    if (!auth.data.user) return failure('unauthenticated', 'Sign in to load this report.');
    const actor = auth.data.user.id;
    if (!validId(actor)) return failure('invalid', 'The session returned an invalid identity.');
    for (const capability of sourceCapabilities) {
      const verdict: unknown = await api.rpc('user_has_capability', {
        target_nonprofit_id: nonprofitId,
        required_cap: capability,
      });
      if (!isRecord(verdict))
        return failure('invalid', 'Report access returned an invalid response.');
      if (verdict.error !== null)
        return failure('failed', 'Report access could not be checked. Reload.');
      if (typeof verdict.data !== 'boolean')
        return failure('invalid', 'Report access was not verified.');
      if (!verdict.data)
        return failure('forbidden', 'This report requires financial, grant, and program access.');
    }
    const membership: unknown = await api.list(
      'nonprofit_team',
      {
        nonprofit_id: nonprofitId,
        profile_id: actor,
        status: 'active',
      },
      { select: 'nonprofit_id, profile_id, status', limit: 1 },
    );
    if (!isRecord(membership))
      return failure('invalid', 'Membership returned an invalid response.');
    if (membership.error !== null)
      return failure('failed', 'Organization membership could not be verified.');
    const members = z
      .object({
        nonprofit_id: z.literal(nonprofitId),
        profile_id: z.literal(actor),
        status: z.literal('active'),
      })
      .array()
      .max(1)
      .safeParse(membership.data);
    if (!members.success)
      return failure('invalid', 'Membership does not match the report organization.');
    if (!members.data.length)
      return failure('forbidden', 'An active organization membership is required.');
    return { data: actor, error: null };
  } catch {
    return failure('failed', 'Report access could not be verified. Reload and sign in again.');
  }
}

async function readPage<S extends Shape>(
  table: string,
  shape: S,
  nonprofitId: string,
  offset: number,
  grantId?: string,
): Promise<GrantReportPage<Parsed<S>>> {
  const fail = (code: ReportReadError['code'], message: string) => ({
    ...failure(code, message),
    count: null,
  });
  if (!validId(nonprofitId) || !Number.isSafeInteger(offset) || offset < 0) {
    return fail('invalid', 'Report organization or page position is invalid.');
  }
  const limit = grantId === undefined ? REPORT_PAGE_SIZE : 1;
  const filters = { nonprofit_id: nonprofitId, ...(grantId === undefined ? {} : { id: grantId }) };
  const options = {
    select: Object.keys(shape).join(', '),
    orderBy: 'id',
    ascending: true,
    limit,
    offset,
    count: 'exact',
  };
  try {
    const response: unknown =
      table === 'financial_transactions'
        ? await financialsApi.listTransactionsFiltered(filters, options)
        : await api.list(table, filters, options);
    if (!isRecord(response))
      return fail('invalid', 'The report source returned an invalid response.');
    if (response.error !== null)
      return fail('failed', 'A report source could not be read. Reload the report.');
    if (
      !Array.isArray(response.data) ||
      response.data.some((row: unknown) => !isRecord(row) || row.nonprofit_id !== nonprofitId)
    ) {
      return fail('invalid', 'Source rows do not match the report organization.');
    }
    const parsed = z
      .object({
        data: z.object(shape).array().max(limit),
        count: z.number().int().nonnegative().nullish(),
      })
      .safeParse(response);
    if (!parsed.success) return fail('invalid', 'Report source fields or page counts are invalid.');
    return { data: parsed.data.data as Parsed<S>[], count: parsed.data.count ?? null, error: null };
  } catch {
    return fail('failed', 'A report source could not be read. Reload the report.');
  }
}

export const grantReportReadsApi: GrantReportReads = {
  authorize,
  async grant(nonprofitId, grantId) {
    if (!validId(grantId)) return failure('invalid', 'Choose an awarded grant for this report.');
    const page = await readPage(
      'nonprofit_grant_applications',
      grantShape,
      nonprofitId,
      0,
      grantId,
    );
    if (page.error) return { data: null, error: page.error };
    if (page.count === null)
      return failure('incomplete', 'The awarded-grant lookup was not counted.');
    if (page.count === 0 && page.data?.length === 0) return { data: null, error: null };
    if (page.count !== 1 || page.data?.length !== 1 || page.data[0].id !== grantId) {
      return failure(
        'invalid',
        'The awarded-grant lookup returned conflicting identities or counts.',
      );
    }
    return { data: page.data[0], error: null };
  },
  allocations: (org, offset) => readPage('grant_allocations', allocationShape, org, offset),
  transactions: (org, offset) => readPage('financial_transactions', transactionShape, org, offset),
  programs: (org, offset) => readPage('nonprofit_programs', programShape, org, offset),
  outcomes: (org, offset) => readPage('nonprofit_program_outcomes', outcomeShape, org, offset),
};
