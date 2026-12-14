import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiInvoke, grantsCreate } = vi.hoisted(() => ({
  apiInvoke: vi.fn(),
  grantsCreate: vi.fn(),
}));

vi.mock('../../../client', () => ({
  default: {
    invoke: apiInvoke,
    query: vi.fn(),
  },
}));

vi.mock('../../grants', () => ({
  grantsApi: {
    create: grantsCreate,
  },
}));

vi.mock('../../assistantActionGuidance', () => ({
  formatEmptyState: vi.fn(() => 'No grants'),
}));

vi.mock('../resolveGrantSaveContext', () => ({
  resolveGrantSaveContext: vi.fn(),
}));

vi.mock('../metadata/grants', () => ({
  GRANTS_CLIENT_META: {},
}));

import { grantHandlers } from './grants';

describe('grant-create handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates baseline grants without created_via and preserves defaults', async () => {
    grantsCreate.mockResolvedValue({ data: { id: 'g-1' }, error: null });

    const res = await grantHandlers['grant-create']({ funder: 'Foundation' }, 'np-1');

    expect(res.success).toBe(true);
    expect(grantsCreate).toHaveBeenCalledTimes(1);
    const arg = grantsCreate.mock.calls[0][0] as Record<string, unknown>;
    expect(arg).toEqual({
      nonprofit_id: 'np-1',
      funder_name: 'Foundation',
      grant_name: 'Untitled Grant',
      amount_requested: 0,
      status: 'identified',
      deadline: null,
    });
    expect('created_via' in arg).toBe(false);
  });

  it('forwards award letter fields and valid restriction_type when provided', async () => {
    grantsCreate.mockResolvedValue({ data: { id: 'g-2' }, error: null });

    const res = await grantHandlers['grant-create'](
      {
        name: 'STEM Award',
        title: 'STEM Innovation Grant',
        funder: 'Bay Area Foundation',
        status: 'awarded',
        amount_awarded: 50000,
        project_period_start: '2026-01-01',
        project_period_end: '2026-12-31',
        notes: 'Restricted to tutoring supplies',
        restriction_type: 'temporarily_restricted',
        report_due_date: '2026-06-30',
        reporting_requirements: [{ report: 'Funder report', due_date: '2026-05-01' }],
      },
      'np-1',
    );

    expect(res.success).toBe(true);
    expect(grantsCreate).toHaveBeenCalledWith({
      nonprofit_id: 'np-1',
      funder_name: 'Bay Area Foundation',
      grant_name: 'STEM Award',
      amount_requested: 0,
      status: 'awarded',
      deadline: null,
      title: 'STEM Innovation Grant',
      amount_awarded: 50000,
      project_period_start: '2026-01-01',
      project_period_end: '2026-12-31',
      notes: 'Restricted to tutoring supplies',
      restriction_type: 'temporarily_restricted',
      reporting_requirements: [{ report: 'Funder report', due_date: '2026-06-30' }],
    });
  });

  it('drops invalid restriction_type and synthesizes reporting_requirements from report_due_date', async () => {
    grantsCreate.mockResolvedValue({ data: { id: 'g-3' }, error: null });

    await grantHandlers['grant-create'](
      {
        name: 'Arts Grant',
        funder: 'Arts Council',
        restriction_type: 'Only for youth theater',
        report_due_date: '2026-09-15',
      },
      'np-1',
    );

    const arg = grantsCreate.mock.calls[0][0] as Record<string, unknown>;
    expect('restriction_type' in arg).toBe(false);
    expect(arg.reporting_requirements).toEqual([
      { report: 'Funder report', due_date: '2026-09-15' },
    ]);
  });

  it('returns failure when grantsApi.create returns an error', async () => {
    grantsCreate.mockResolvedValue({ data: null, error: { message: 'db error' } });

    const res = await grantHandlers['grant-create']({ name: 'Broken Grant' }, 'np-1');
    expect(res.success).toBe(false);
    expect(res.message).toContain('db error');
  });

  it('commits staged NOFO intake via grant-api without calling grantsApi.create', async () => {
    apiInvoke.mockResolvedValue({
      data: {
        ok: true,
        grant: { id: 'opp-1', title: 'Updated NOFO Title' },
        applicationId: 'app-1',
      },
      error: null,
    });

    const res = await grantHandlers['grant-create'](
      {
        __nofo_intake: true,
        __work_item_id: 'wi-123',
        name: 'Updated NOFO Title',
        funder: 'DOE',
        amount: 250000,
        deadline: '2026-10-01',
        summary: 'Clean energy schools grant',
      },
      'np-1',
    );

    expect(res.success).toBe(true);
    expect(grantsCreate).not.toHaveBeenCalled();
    expect(apiInvoke).toHaveBeenCalledWith('grant-api', {
      action: 'commit-rfp-intake',
      nonprofitId: 'np-1',
      workItemId: 'wi-123',
      overrides: {
        title: 'Updated NOFO Title',
        funder_name: 'DOE',
        amount_requested: 250000,
        deadline: '2026-10-01',
        description: 'Clean energy schools grant',
      },
    });
    expect(res.message).toContain('Updated NOFO Title');
  });

  it('fails closed when __nofo_intake is true without __work_item_id or when invoke errors', async () => {
    const missingId = await grantHandlers['grant-create'](
      { __nofo_intake: true, name: 'X' },
      'np-1',
    );
    expect(missingId.success).toBe(false);
    expect(apiInvoke).not.toHaveBeenCalled();

    apiInvoke.mockResolvedValue({ data: null, error: { message: 'Approver required' } });
    const invokeErr = await grantHandlers['grant-create'](
      { __nofo_intake: true, __work_item_id: 'wi-1', name: 'X' },
      'np-1',
    );
    expect(invokeErr.success).toBe(false);
    expect(invokeErr.message).toContain('Approver required');
  });
});
