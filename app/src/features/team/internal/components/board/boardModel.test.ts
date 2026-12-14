import { describe, expect, it } from 'vitest';
import type { BoardTaskRow, BoardWorkItemRow } from '@api';
import {
  applyFilter,
  buildBoard,
  cardFromTask,
  cardFromWorkItem,
  cardsByStage,
  decisionFor,
  viewerFromTeam,
  waitingOnFor,
  waitsOnViewer,
} from './boardModel';
import type { TeamRosterRow } from '../routing/routingModel';

/**
 * The board's rules, pinned against the server's: named until the window
 * passes, then any approver; unrouted rows on the tier alone; a viewer below
 * the floor decides nothing; task moves belong to the people on the task.
 */
const NOW = new Date('2026-09-17T12:00:00Z');

const team: TeamRosterRow[] = [
  { id: 'm-owner', profile_id: 'u-owner', role: 'owner', status: 'active', full_name: 'Ana Owner' },
  {
    id: 'm-approver',
    profile_id: 'u-approver',
    role: 'staff',
    operator_role: 'approver',
    status: 'active',
    full_name: 'Ben Approver',
  },
  { id: 'm-staff', profile_id: 'u-staff', role: 'staff', status: 'active', full_name: 'Cy Staff' },
];

const task = (over: Partial<BoardTaskRow> = {}): BoardTaskRow => ({
  id: 't1',
  nonprofit_id: 'org',
  assigner_profile_id: 'u-owner',
  assignee_profile_id: 'u-staff',
  title: 'Send the Q3 report',
  body: null,
  status: 'open',
  work_item_id: null,
  due_date: null,
  priority: 'medium',
  created_at: '2026-09-16T10:00:00Z',
  updated_at: '2026-09-16T10:00:00Z',
  completed_at: null,
  ...over,
});

const item = (over: Partial<BoardWorkItemRow> = {}): BoardWorkItemRow => ({
  id: 'w1',
  nonprofit_id: 'org',
  capability_key: 'finance.expense_approval',
  title: 'Reimburse the venue deposit',
  description: null,
  status: 'pending_approval',
  priority: 'medium',
  approval_route: { approverTeamMemberId: 'm-approver' },
  requested_by: 'u-staff',
  assigned_to: null,
  approved_by: null,
  approved_at: null,
  rejected_at: null,
  executed_at: null,
  resolution_note: null,
  escalation_at: '2026-09-18T10:00:00Z',
  decided_out_of_route: false,
  entity_version: 3,
  observed_clock: 41,
  created_at: '2026-09-16T11:00:00Z',
  updated_at: '2026-09-16T11:00:00Z',
  ...over,
});

describe('viewerFromTeam', () => {
  it('resolves the viewer from the roster with the effective role', () => {
    expect(viewerFromTeam(team, 'u-approver')).toEqual({
      userId: 'u-approver',
      teamMemberId: 'm-approver',
      role: 'approver',
      canDecide: true,
    });
    expect(viewerFromTeam(team, 'u-staff').canDecide).toBe(false);
    expect(viewerFromTeam(team, 'u-stranger').teamMemberId).toBeNull();
    expect(viewerFromTeam(team, null).canDecide).toBe(false);
  });
});

describe('waitingOnFor and decisionFor', () => {
  it('waits on the named person until the window passes', () => {
    const w = waitingOnFor(item(), team, NOW);
    expect(w).toEqual({
      kind: 'named',
      teamMemberId: 'm-approver',
      name: 'Ben Approver',
      until: '2026-09-18T10:00:00Z',
    });
    expect(decisionFor(w, viewerFromTeam(team, 'u-approver'))).toEqual({
      allowed: true,
      outOfRoute: false,
    });
    const owner = decisionFor(w, viewerFromTeam(team, 'u-owner'));
    expect(owner.allowed).toBe(false);
    if (!owner.allowed) {
      expect(owner.why).toBe('named_elsewhere');
      expect(owner.reason).toMatch(/Waits on Ben Approver until/);
    }
  });

  it('opens to any approver once the window passes, and says so', () => {
    const w = waitingOnFor(item(), team, new Date('2026-09-18T10:00:01Z'));
    expect(w.kind).toBe('escalated');
    expect(decisionFor(w, viewerFromTeam(team, 'u-owner'))).toEqual({
      allowed: true,
      outOfRoute: true,
    });
    // The named person deciding late is still in route, as the server reads it.
    expect(decisionFor(w, viewerFromTeam(team, 'u-approver'))).toEqual({
      allowed: true,
      outOfRoute: false,
    });
  });

  it('treats an unrouted row as any approver, tier floor only', () => {
    const w = waitingOnFor(item({ approval_route: { origin: 'phil_chat' } }), team, NOW);
    expect(w).toEqual({ kind: 'unrouted' });
    expect(decisionFor(w, viewerFromTeam(team, 'u-owner'))).toEqual({
      allowed: true,
      outOfRoute: false,
    });
  });

  it('refuses anyone below the approver floor, named or not', () => {
    const staff = viewerFromTeam(team, 'u-staff');
    const named = decisionFor(waitingOnFor(item(), team, NOW), staff);
    expect(named.allowed).toBe(false);
    if (!named.allowed) {
      expect(named.why).toBe('below_floor');
      expect(named.reason).toMatch(/Approver or above/);
    }
    const open = decisionFor({ kind: 'unrouted' }, staff);
    expect(open.allowed).toBe(false);
  });

  it('names the approver even when the roster no longer has them', () => {
    const w = waitingOnFor(item({ approval_route: { approverTeamMemberId: 'm-gone' } }), team, NOW);
    expect(w.kind === 'named' && w.name).toBe('a named approver');
  });
});

describe('cards', () => {
  it('puts a task in its stage and offers moves only to its people', () => {
    const mine = cardFromTask(task(), team, viewerFromTeam(team, 'u-staff'));
    expect(mine.stage).toBe('open');
    expect(mine.isMine).toBe(true);
    expect(mine.moves.map((m) => m.to)).toEqual(['in_progress']);
    expect(mine.personName).toBe('Cy Staff');

    const assigner = cardFromTask(
      task({ status: 'in_progress' }),
      team,
      viewerFromTeam(team, 'u-owner'),
    );
    expect(assigner.stage).toBe('in_progress');
    expect(assigner.moves.map((m) => m.to)).toEqual(['done', 'open']);

    const bystander = cardFromTask(task(), team, viewerFromTeam(team, 'u-approver'));
    expect(bystander.isMine).toBe(false);
    expect(bystander.moves).toEqual([]);

    const cancelled = cardFromTask(
      task({ status: 'cancelled' }),
      team,
      viewerFromTeam(team, 'u-staff'),
    );
    expect(cancelled.stage).toBe('done');
    expect(cancelled.outcome).toBe('cancelled');
    expect(cancelled.moves).toEqual([]);

    const waiting = cardFromTask(
      task({ status: 'pending_approval' }),
      team,
      viewerFromTeam(team, 'u-staff'),
    );
    expect(waiting.stage).toBe('waiting');
    expect(waiting.moves).toEqual([]);
  });

  it('maps work-item statuses onto stages and keeps the capability label', () => {
    const viewer = viewerFromTeam(team, 'u-approver');
    const pending = cardFromWorkItem(item(), team, viewer, NOW);
    expect(pending.stage).toBe('waiting');
    expect(pending.capability).toBe('Approve an expense');
    expect(pending.decision).toEqual({ allowed: true, outOfRoute: false });
    expect(pending.entityVersion).toBe(3);
    expect(pending.personName).toBe('Cy Staff');

    expect(cardFromWorkItem(item({ status: 'approved' }), team, viewer, NOW).stage).toBe(
      'in_progress',
    );
    expect(cardFromWorkItem(item({ status: 'executed' }), team, viewer, NOW).stage).toBe('done');
    const rejected = cardFromWorkItem(item({ status: 'rejected' }), team, viewer, NOW);
    expect(rejected.stage).toBe('done');
    expect(rejected.outcome).toBe('sent_back');
    expect(rejected.decision).toBeNull();
  });

  it('humanizes generic slug titles and strips machine staging boilerplate on work items', () => {
    const viewer = viewerFromTeam(team, 'u-approver');
    const rawProgram = cardFromWorkItem(
      item({
        id: 'w-slug',
        capability_key: 'program-create',
        title: 'Program create',
        description:
          'Stage program-create for approval\nRecord: not specified by the staged action\nAsked in chat: "Add Youth Leadership"',
      }),
      team,
      viewer,
      NOW,
    );
    expect(rawProgram.sourceId).toBe('w-slug');
    expect(rawProgram.title).toBe('Create program');
    expect(rawProgram.detail).toBe('Asked in chat: "Add Youth Leadership"');

    const withRecordHint = cardFromWorkItem(
      item({
        id: 'w-fund',
        title: 'Fund upsert',
        description: 'Stage fund-upsert for approval\nRecord: name=Youth Literacy, amount=$40,000',
      }),
      team,
      viewer,
      NOW,
    );
    expect(withRecordHint.title).toBe('Stage fund: Youth Literacy');
    expect(withRecordHint.detail).toBe('Record: name=Youth Literacy, amount=$40,000');

    const donorCreate = cardFromWorkItem(
      item({
        title: 'Donor create',
        description: 'Stage donor-create for approval\nRecord: not specified by the staged action',
      }),
      team,
      viewer,
      NOW,
    );
    expect(donorCreate.title).toBe('Add donor');
    expect(donorCreate.detail).toBe('Awaiting approval before changes run.');

    const teamInvite = cardFromWorkItem(
      item({ title: 'Team invite', description: '   ' }),
      team,
      viewer,
      NOW,
    );
    expect(teamInvite.title).toBe('Invite teammate');
    expect(teamInvite.detail).toBe('Awaiting approval before changes run.');

    const blankTitle = cardFromWorkItem(
      item({ title: '   ', description: null }),
      team,
      viewer,
      NOW,
    );
    expect(blankTitle.title).toBe('Staged proposal');
    expect(blankTitle.detail).toBeNull();
  });
});

describe('filters and grouping', () => {
  it('Waiting on me is the named person, or any approver after the window', () => {
    const rows = { tasks: [task()], workItems: [item(), item({ id: 'w2', approval_route: {} })] };
    const approver = viewerFromTeam(team, 'u-approver');
    const forApprover = applyFilter(
      buildBoard(rows, team, approver, NOW),
      'waiting_on_me',
      approver,
    );
    expect(forApprover.map((c) => c.id).sort()).toEqual(['item:w1', 'item:w2']);

    const owner = viewerFromTeam(team, 'u-owner');
    const forOwner = applyFilter(buildBoard(rows, team, owner, NOW), 'waiting_on_me', owner);
    expect(forOwner.map((c) => c.id)).toEqual(['item:w2']);

    const later = new Date('2026-09-19T00:00:00Z');
    const forOwnerLater = applyFilter(buildBoard(rows, team, owner, later), 'waiting_on_me', owner);
    expect(forOwnerLater.map((c) => c.id).sort()).toEqual(['item:w1', 'item:w2']);

    const staff = viewerFromTeam(team, 'u-staff');
    expect(applyFilter(buildBoard(rows, team, staff, NOW), 'waiting_on_me', staff)).toEqual([]);
    expect(
      applyFilter(buildBoard(rows, team, staff, NOW), 'mine', staff)
        .map((c) => c.id)
        .sort(),
    ).toEqual(['item:w1', 'item:w2', 'task:t1']);
  });

  it('groups newest first into the four stages', () => {
    const rows = {
      tasks: [task(), task({ id: 't2', status: 'done', created_at: '2026-09-17T09:00:00Z' })],
      workItems: [item()],
    };
    const cards = buildBoard(rows, team, viewerFromTeam(team, 'u-owner'), NOW);
    expect(cards.map((c) => c.id)).toEqual(['task:t2', 'item:w1', 'task:t1']);
    const grouped = cardsByStage(cards);
    expect(grouped.open.map((c) => c.id)).toEqual(['task:t1']);
    expect(grouped.in_progress).toEqual([]);
    expect(grouped.waiting.map((c) => c.id)).toEqual(['item:w1']);
    expect(grouped.done.map((c) => c.id)).toEqual(['task:t2']);
    expect(waitsOnViewer(grouped.waiting[0], viewerFromTeam(team, 'u-owner'))).toBe(false);
  });
});
