import { describe, expect, it } from 'vitest';
import type { PhilJobRow, PhilWorkItemRow } from '@api';
import {
  changesSinceLabel,
  buildLedger,
  groupLedger,
  humanizeJobType,
  isOrbFresh,
  mapJobRow,
  mapWorkItemRow,
  redraftPromptFor,
  relativeTimeLabel,
  resolveWorkspaceTab,
  statusLabelFor,
  taskTimestampLabel,
} from './agentTaskLedger';

const workItem = (over: Partial<PhilWorkItemRow> = {}): PhilWorkItemRow => ({
  approval_route: {},
  approved_at: null,
  approved_by: null,
  assigned_to: null,
  assistant_key: 'grants',
  capability_key: 'grant_submit',
  conversation_id: 'conv-1',
  created_at: '2026-07-22T10:00:00Z',
  description: 'Submit the Acme application',
  draft_action: {},
  entity_version: 3,
  executed_at: null,
  id: 'wi-1',
  nonprofit_id: 'org-1',
  priority: 'normal',
  rejected_at: null,
  requested_by: null,
  resolution_note: null,
  status: 'pending_approval',
  task_id: null,
  title: 'Submit Acme grant application',
  trace: {},
  updated_at: '2026-07-22T10:05:00Z',
  ...over,
});

/**
 * Executability is injected, so these two stand in for the real resolver.
 * `runnable` is the default because every existing case here is about status
 * mapping, not about dead drafts.
 */
const runnable = () => true;
const dead = () => false;

const job = (over: Partial<PhilJobRow> = {}): PhilJobRow => ({
  created_at: '2026-07-22T09:00:00Z',
  id: 'job-1',
  job_type: 'grant_discovery_scan',
  nonprofit_id: 'org-1',
  payload: {},
  result: null,
  status: 'processing',
  updated_at: '2026-07-22T09:30:00Z',
  user_id: 'user-1',
  ...over,
});

describe('mapWorkItemRow', () => {
  it('maps every surfaced status and excludes draft and unknown statuses', () => {
    expect(mapWorkItemRow(workItem({ status: 'pending_approval' }), true, runnable)?.status).toBe(
      'needs_approval',
    );
    expect(mapWorkItemRow(workItem({ status: 'approved' }), true, runnable)?.status).toBe(
      'running',
    );
    expect(mapWorkItemRow(workItem({ status: 'executing' }), true, runnable)?.status).toBe(
      'running',
    );
    const executed = mapWorkItemRow(
      workItem({ status: 'executed', executed_at: '2026-07-22T11:00:00Z' }),
      true,
      runnable,
    );
    expect(executed?.status).toBe('done');
    expect(executed?.resolution).toBe('executed');
    expect(executed?.resolvedAt).toBe('2026-07-22T11:00:00Z');
    expect(mapWorkItemRow(workItem({ status: 'draft' }), true, runnable)).toBeNull();
    expect(mapWorkItemRow(workItem({ status: 'sideways' }), true, runnable)).toBeNull();
  });

  it('maps rejected and cancelled as done with a resolution, never as failed', () => {
    const rejected = mapWorkItemRow(
      workItem({ status: 'rejected', rejected_at: '2026-07-22T11:30:00Z' }),
      true,
      runnable,
    );
    expect(rejected?.status).toBe('done');
    expect(rejected?.resolution).toBe('rejected');
    const cancelled = mapWorkItemRow(workItem({ status: 'cancelled' }), true, runnable);
    expect(cancelled?.status).toBe('done');
    expect(cancelled?.resolution).toBe('cancelled');
    // Terminal without explicit timestamps falls back to updated_at.
    expect(cancelled?.resolvedAt).toBe('2026-07-22T10:05:00Z');
  });

  it('grants canDecide only to approvers on pending items', () => {
    expect(mapWorkItemRow(workItem(), true, runnable)?.canDecide).toBe(true);
    expect(mapWorkItemRow(workItem(), false, runnable)?.canDecide).toBe(false);
    expect(mapWorkItemRow(workItem({ status: 'executing' }), true, runnable)?.canDecide).toBe(
      false,
    );
  });

  it('falls back to a plain title and fails closed on a missing id', () => {
    expect(mapWorkItemRow(workItem({ title: '   ' }), true, runnable)?.title).toBe('Phil action');
    expect(mapWorkItemRow(workItem({ id: '' }), true, runnable)).toBeNull();
  });

  it('carries the org clock and counts what landed after Phil looked', () => {
    // The org clock (docs/engineering/ADR_ORG_CLOCK.md): observed_clock is read
    // defensively off the row (the generated type predates the column) and the
    // count is the org clock at load minus it, never negative, null when unknown.
    const seen = workItem({ observed_clock: 141 } as Partial<PhilWorkItemRow>);
    const record = mapWorkItemRow(seen, true, runnable, 144);
    expect(record?.observedClock).toBe(141);
    expect(record?.changesSinceProposal).toBe(3);
    expect(record?.orgClockAtLoad).toBe(144);
    expect(mapWorkItemRow(seen, true, runnable, 141)?.changesSinceProposal).toBe(0);
    expect(mapWorkItemRow(seen, true, runnable, 140)?.changesSinceProposal).toBe(0);
    expect(mapWorkItemRow(seen, true, runnable, null)?.changesSinceProposal).toBeNull();
    const asString = workItem({ observed_clock: '141' } as unknown as Partial<PhilWorkItemRow>);
    expect(mapWorkItemRow(asString, true, runnable, 144)?.observedClock).toBe(141);
    const unknown = mapWorkItemRow(workItem(), true, runnable, 144);
    expect(unknown?.observedClock).toBeNull();
    expect(unknown?.changesSinceProposal).toBeNull();
    expect(unknown?.orgClockAtLoad).toBe(144);
  });

  it('carries the outside proposer from approval_route, and none for Phil', () => {
    const fromMcp = workItem({
      requested_by: 'user-1',
      approval_route: {
        origin: 'mcp.key.key-1',
        proposer: {
          kind: 'mcp_key',
          keyId: 'key-1',
          keyName: 'Grant scout',
          actsForUserId: 'user-1',
          clientLabel: 'Claude Desktop',
        },
      },
    });
    expect(mapWorkItemRow(fromMcp, true, runnable)?.proposer).toEqual({
      kind: 'mcp_key',
      keyId: 'key-1',
      keyName: 'Grant scout',
      actsForUserId: 'user-1',
      clientLabel: 'Claude Desktop',
    });
    const fromPhil = workItem({ approval_route: { origin: 'phil_chat' } });
    expect(mapWorkItemRow(fromPhil, true, runnable)?.proposer).toBeNull();
    expect(mapJobRow(job())?.proposer).toBeNull();
  });
});

describe('changesSinceLabel', () => {
  it("names the count in the approver's words and never the clock", () => {
    expect(changesSinceLabel(1)).toBe('1 change since Phil proposed this');
    expect(changesSinceLabel(3)).toBe('3 changes since Phil proposed this');
    expect(changesSinceLabel(-2)).toBe('0 changes since Phil proposed this');
  });
});

describe('mapJobRow', () => {
  it('maps job statuses and extracts the failure note from result.error', () => {
    expect(mapJobRow(job({ status: 'pending' }))?.status).toBe('running');
    expect(mapJobRow(job({ status: 'processing' }))?.status).toBe('running');
    expect(mapJobRow(job({ status: 'completed' }))?.resolution).toBe('completed');
    const failed = mapJobRow(job({ status: 'failed', result: { error: 'Provider timeout' } }));
    expect(failed?.status).toBe('failed');
    expect(failed?.failureNote).toBe('Provider timeout');
    expect(mapJobRow(job({ status: 'failed', result: { error: 42 } }))?.failureNote).toBeNull();
    expect(mapJobRow(job({ status: 'mystery' }))).toBeNull();
  });

  it('humanizes the job_type into the title', () => {
    expect(mapJobRow(job())?.title).toBe('Grant discovery scan');
  });
});

describe('humanizeJobType', () => {
  it('turns snake and kebab case into a sentence and falls back plainly', () => {
    expect(humanizeJobType('grant_discovery_scan')).toBe('Grant discovery scan');
    expect(humanizeJobType('import-donors')).toBe('Import donors');
    expect(humanizeJobType('')).toBe('Phil job');
    expect(humanizeJobType(null)).toBe('Phil job');
  });
});

describe('resolveWorkspaceTab', () => {
  it('prefers an exact tab id across keys, then keywords, then the phil fallback', () => {
    expect(resolveWorkspaceTab('grants')).toBe('grants');
    expect(resolveWorkspaceTab('grant_submit', 'assist')).toBe('grants');
    expect(resolveWorkspaceTab('stewardship_draft')).toBe('donors');
    expect(resolveWorkspaceTab('expense_categorize')).toBe('financials');
    expect(resolveWorkspaceTab('campaign_map_visibility')).toBe('campaigns');
    expect(resolveWorkspaceTab('program_public_visibility')).toBe('programs');
    expect(resolveWorkspaceTab(null, undefined, 'mystery_key')).toBe('phil');
  });
});

describe('buildLedger + groupLedger', () => {
  it('merges both sources newest-first, drops unmappable rows, and groups by status', () => {
    const records = buildLedger(
      [
        workItem({ id: 'wi-1', status: 'pending_approval', updated_at: '2026-07-22T10:00:00Z' }),
        workItem({ id: 'wi-2', status: 'draft' }),
        workItem({
          id: 'wi-3',
          status: 'executed',
          executed_at: '2026-07-22T12:00:00Z',
          updated_at: '2026-07-22T12:00:00Z',
        }),
      ],
      [
        job({ id: 'job-1', status: 'processing', updated_at: '2026-07-22T11:00:00Z' }),
        job({
          id: 'job-2',
          status: 'failed',
          updated_at: '2026-07-22T13:00:00Z',
          result: { error: 'boom' },
        }),
      ],
      true,
      runnable,
    );
    expect(records.map((r) => r.id)).toEqual([
      'job:job-2',
      'work_item:wi-3',
      'job:job-1',
      'work_item:wi-1',
    ]);

    const groups = groupLedger(records);
    expect(groups.needsApproval.map((r) => r.id)).toEqual(['work_item:wi-1']);
    expect(groups.running.map((r) => r.id)).toEqual(['job:job-1']);
    // Recent interleaves done + failed by resolution time, newest first.
    expect(groups.recent.map((r) => r.id)).toEqual(['job:job-2', 'work_item:wi-3']);
  });
});

describe('isOrbFresh', () => {
  it('keeps orbs for recently touched running rows and denies stale ones', () => {
    const now = Date.parse('2026-07-22T12:00:00Z');
    const fresh = mapJobRow(job({ status: 'processing', updated_at: '2026-07-22T11:00:00Z' }))!;
    const stale = mapJobRow(job({ status: 'processing', updated_at: '2026-06-15T11:00:00Z' }))!;
    expect(isOrbFresh(fresh, now)).toBe(true);
    expect(isOrbFresh(stale, now)).toBe(false);
    expect(isOrbFresh({ ...fresh, updatedAt: 'not-a-date' }, now)).toBe(false);
  });
});

describe('labels', () => {
  it('labels statuses honestly, including human decisions', () => {
    expect(statusLabelFor(mapWorkItemRow(workItem(), true, runnable)!)).toBe('Needs your approval');
    expect(statusLabelFor(mapWorkItemRow(workItem({ status: 'rejected' }), true, runnable)!)).toBe(
      'Declined',
    );
    expect(statusLabelFor(mapWorkItemRow(workItem({ status: 'cancelled' }), true, runnable)!)).toBe(
      'Cancelled',
    );
    expect(statusLabelFor(mapJobRow(job({ status: 'failed' }))!)).toBe('Failed');
  });

  it('renders locale-aware relative timestamps and status-aware lines', () => {
    const now = new Date('2026-07-22T11:00:00Z');
    expect(relativeTimeLabel('2026-07-22T10:00:00Z', now)).toContain('hour');
    expect(relativeTimeLabel('not-a-date', now)).toBe('');
    expect(relativeTimeLabel(null, now)).toBe('');

    const running = mapJobRow(job({ status: 'processing' }))!;
    expect(taskTimestampLabel(running, now).startsWith('Started')).toBe(true);
    const pending = mapWorkItemRow(workItem(), true, runnable)!;
    expect(taskTimestampLabel(pending, now).startsWith('Requested')).toBe(true);
  });
});

describe('a pending draft that can no longer run', () => {
  it('offers a re-draft instead of an approval that would fail', () => {
    const alive = mapWorkItemRow(workItem(), true, runnable)!;
    expect(alive.draftExecutable).toBe(true);
    expect(alive.canDecide).toBe(true);
    expect(alive.canRedraft).toBe(false);

    const stale = mapWorkItemRow(workItem(), true, dead)!;
    expect(stale.draftExecutable).toBe(false);
    // The whole point: Approve is withdrawn rather than left to fail.
    expect(stale.canDecide).toBe(false);
    expect(stale.canRedraft).toBe(true);
  });

  it('never offers a re-draft to someone who could not approve either', () => {
    const stale = mapWorkItemRow(workItem(), false, dead)!;
    expect(stale.canDecide).toBe(false);
    expect(stale.canRedraft).toBe(false);
  });

  it('does not ask about drafts on rows that are already resolved', () => {
    let asked = 0;
    const counting = () => {
      asked += 1;
      return false;
    };
    const executed = mapWorkItemRow(
      workItem({ status: 'executed', executed_at: '2026-07-22T12:00:00Z' }),
      true,
      counting,
    )!;
    expect(asked).toBe(0);
    expect(executed.draftExecutable).toBe(true);
    expect(executed.canRedraft).toBe(false);
  });

  it('tells Phil not to reuse the draft that is broken', () => {
    const stale = mapWorkItemRow(workItem(), true, dead)!;
    const prompt = redraftPromptFor(stale);
    expect(prompt).toContain('Submit Acme grant application');
    expect(prompt).toContain('Grants');
    expect(prompt).toMatch(/rather than reusing it/);
  });

  it('a job is never a re-draft candidate', () => {
    const record = mapJobRow(job())!;
    expect(record.draftExecutable).toBe(true);
    expect(record.canRedraft).toBe(false);
  });
});
