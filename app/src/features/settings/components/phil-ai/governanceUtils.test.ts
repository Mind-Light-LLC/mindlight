import { describe, expect, it } from 'vitest';

import { buildGovernanceSnapshot, formatRoleLabel } from './governanceUtils';

describe('governanceUtils', () => {
  it('formats a snake_case role as a label', () => {
    expect(formatRoleLabel('executive_director')).toBe('Executive Director');
    expect(formatRoleLabel(null)).toBe('Unassigned');
  });

  it('summarizes live governance signals from usage, memory, queue, and run data', () => {
    const snapshot = buildGovernanceSnapshot({
      usage: {
        total_requests_all_time: 184,
        grant_writes_monthly: 2,
        grant_writes_count: 8,
      },
      team: [
        { profile_id: 'p-1', role: 'admin' },
        { profile_id: 'p-2', role: 'staff' },
      ],
      memoryEntries: [
        { id: 'm-1', status: 'approved', visibility: 'team' },
        { id: 'm-2', status: 'candidate', visibility: 'admins' },
        { id: 'm-3', status: 'candidate', visibility: 'private' },
      ],
      workItems: [
        { id: 'w-1', status: 'pending_approval', requested_by: 'p-1' },
        { id: 'w-2', status: 'rejected', requested_by: 'p-2' },
      ],
      assistantRuns: [
        {
          id: 'r-1',
          profile_id: 'p-1',
          assistant_key: 'grants',
          run_status: 'completed',
          created_at: new Date().toISOString(),
        },
        {
          id: 'r-2',
          profile_id: 'p-1',
          assistant_key: 'grants',
          run_status: 'failed',
          created_at: new Date().toISOString(),
        },
        {
          id: 'r-3',
          profile_id: 'p-2',
          assistant_key: 'team',
          run_status: 'completed',
          created_at: '2020-01-01T00:00:00.000Z',
        },
      ],
    });

    expect(snapshot.workspace.totalRequestsAllTime).toBe(184);
    expect(snapshot.memory.candidateCount).toBe(2);
    expect(snapshot.memory.adminCount).toBe(1);
    expect(snapshot.queue.pendingCount).toBe(1);
    expect(snapshot.activity.recentRunCount).toBe(2);
    expect(snapshot.activity.failedRunCount).toBe(1);
    expect(snapshot.activity.memberActivity['p-1']).toMatchObject({
      recentRuns: 2,
      pendingApprovalsRequested: 1,
      failedRuns: 1,
    });
    expect(snapshot.activity.memberActivity['p-2']).toMatchObject({
      lifetimeRuns: 1,
      rejectedActions: 1,
    });
    expect(snapshot.activity.topAssistants[0]).toEqual({ assistantKey: 'grants', count: 2 });
  });
});
