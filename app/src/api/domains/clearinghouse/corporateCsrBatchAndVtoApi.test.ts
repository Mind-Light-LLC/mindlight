import { beforeEach, describe, expect, it, vi } from 'vitest';

interface MockResponse {
  data: unknown;
  error: { message: string } | null;
}

const tableResponses = new Map<string, MockResponse[]>();

function queueResponse(table: string, data: unknown, error: { message: string } | null = null) {
  const existing = tableResponses.get(table) ?? [];
  existing.push({ data, error });
  tableResponses.set(table, existing);
}

function nextResponse(table: string): MockResponse {
  return tableResponses.get(table)?.shift() ?? { data: null, error: null };
}

function makeChain(table: string) {
  const chain: Record<string, unknown> = {};
  const passthrough = () => chain;
  Object.assign(chain, {
    select: passthrough,
    insert: passthrough,
    update: passthrough,
    eq: passthrough,
    in: passthrough,
    is: passthrough,
    order: passthrough,
    limit: () => Promise.resolve(nextResponse(table)),
    single: () => Promise.resolve(nextResponse(table)),
    maybeSingle: () => Promise.resolve(nextResponse(table)),
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => makeChain(table),
      auth: {
        getUser: () => Promise.resolve({ data: { user: { id: 'controller-1' } }, error: null }),
      },
    },
  },
}));

const {
  approveCorporatePayoutBatch,
  listCorporatePayoutBatches,
  listCorporateVolunteerLogs,
  logEmployeeVolunteerHours,
  stageCorporatePayoutBatch,
} = await import('./corporateCsrBatchAndVtoApi');

beforeEach(() => {
  tableResponses.clear();
});

describe('corporateCsrBatchAndVtoApi', () => {
  it('lists payout batches and volunteer logs for a corporate principal', async () => {
    queueResponse('corporate_payout_batches', [{ id: 'batch-1', batch_label: 'Nov Batch' }]);
    queueResponse('corporate_volunteer_logs', [{ id: 'vlog-1', hours_logged: 4 }]);

    const batches = await listCorporatePayoutBatches('corp-1');
    const logs = await listCorporateVolunteerLogs('corp-1');
    expect(batches.error).toBeNull();
    expect(batches.data).toHaveLength(1);
    expect(logs.error).toBeNull();
    expect(logs.data).toHaveLength(1);
  });

  it('rejects empty inputs on stage, approve, and volunteer logging', async () => {
    const badBatch = await stageCorporatePayoutBatch({
      corporatePrincipalId: 'corp-1',
      batchLabel: '',
      fiscalYear: 2026,
      fiscalQuarter: 'Q4',
      matchRequestIds: [],
    });
    expect(badBatch.error?.message).toMatch(/required/i);

    const badApprove = await approveCorporatePayoutBatch({ batchId: '' });
    expect(badApprove.error?.message).toMatch(/batchId/i);

    const badHours = await logEmployeeVolunteerHours({
      corporatePrincipalId: 'corp-1',
      employeeId: 'emp-1',
      nonprofitName: 'Oakland Pantry',
      hoursLogged: 0,
    });
    expect(badHours.error?.message).toMatch(/greater than zero/i);
  });
});
