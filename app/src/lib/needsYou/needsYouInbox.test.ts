import { describe, expect, it } from 'vitest';
import { deriveNeedsYouItems, toPhilApprovalInboxRow } from './needsYouInbox';

/**
 * deriveNeedsYouItems merges the inbox sources into one deterministically ranked
 * list (deadlines, then teammate work, then Phil tasks, then suggested edits),
 * filters closed Phil tasks, and never reads tier/payment signals.
 */

describe('deriveNeedsYouItems', () => {
  it('merges all sources and ranks by source band', () => {
    const items = deriveNeedsYouItems({
      philTasks: [
        { id: 'p', title: 'Phil task', status: 'open', updated_at: '2026-06-01T00:00:00Z' },
      ],
      suggestedEdits: [
        { id: 's', title: 'Edit', subtitle: null, createdAt: '2026-06-01T00:00:00Z' },
      ],
      deadlines: [
        { id: 'd', title: 'Report due', dueAt: '2026-07-01T00:00:00Z', targetTab: 'grants' },
      ],
      teammateTasks: [
        { id: 't', title: 'From Sam', subtitle: 'do it', createdAt: '2026-06-10T00:00:00Z' },
      ],
    });
    expect(items.map((i) => i.source)).toEqual([
      'deadline',
      'teammate',
      'phil_task',
      'suggested_edit',
    ]);
  });

  it('filters out closed Phil tasks', () => {
    const items = deriveNeedsYouItems({
      philTasks: [{ id: 'p', title: 'done', status: 'completed', updated_at: null }],
      suggestedEdits: [],
      deadlines: [],
    });
    expect(items).toHaveLength(0);
  });

  it('teammate tasks carry no deep link and surface their subtitle', () => {
    const items = deriveNeedsYouItems({
      philTasks: [],
      suggestedEdits: [],
      deadlines: [],
      teammateTasks: [{ id: 't', title: 'X', subtitle: 'detail', createdAt: null }],
    });
    expect(items[0]).toMatchObject({ source: 'teammate', targetTab: null, subtitle: 'detail' });
  });

  it('empty input yields an empty list (honest empty)', () => {
    expect(deriveNeedsYouItems({ philTasks: [], suggestedEdits: [], deadlines: [] })).toEqual([]);
  });

  it('ranks Phil approvals first and prefixes their work-item id', () => {
    const items = deriveNeedsYouItems({
      philTasks: [],
      suggestedEdits: [],
      deadlines: [
        { id: 'd', title: 'Report due', dueAt: '2026-07-01T00:00:00Z', targetTab: 'grants' },
      ],
      teammateTasks: [{ id: 't', title: 'From Sam', subtitle: 'do it', createdAt: null }],
      approvals: [
        {
          id: 'w1',
          title: 'Add donor',
          subtitle: 'Phil drafted this',
          createdAt: '2026-06-12T00:00:00Z',
        },
      ],
    });
    expect(items[0]).toMatchObject({ source: 'approval', id: 'approval-w1', targetTab: null });
    expect(items.map((i) => i.source)).toEqual(['approval', 'deadline', 'teammate']);
  });
});

describe('toPhilApprovalInboxRow', () => {
  it("takes the subtitle from the description's first line (Phil's intent)", () => {
    const row = toPhilApprovalInboxRow({
      id: 'wi-1',
      title: 'Set program public visibility',
      description:
        'Show the Youth Coding program on the Discovery Map\nRecord: programId=prog-77\nAsked in chat: "put it on the map"',
      created_at: '2026-07-25T00:00:00Z',
    });
    expect(row).toEqual({
      id: 'wi-1',
      title: 'Set program public visibility',
      subtitle: 'Show the Youth Coding program on the Discovery Map',
      createdAt: '2026-07-25T00:00:00Z',
      // No viewer passed, so no claim of ownership is made.
      routedToViewer: false,
    });
  });

  it('falls back rather than rendering blank, and drops a row with no id', () => {
    expect(toPhilApprovalInboxRow({ id: 'wi-2', title: '  ', description: '' })).toEqual({
      id: 'wi-2',
      title: 'Phil action',
      subtitle: null,
      createdAt: null,
      routedToViewer: false,
    });
    expect(toPhilApprovalInboxRow({ title: 'orphan' })).toBeNull();
  });
});

describe('toPhilApprovalInboxRow routing', () => {
  const TEAM_ID = '4740cda3-c601-4c06-b16a-4a1966a9e7ad';
  const routed = {
    id: 'wi-9',
    title: 'Grant application drafted: CalHFA',
    approval_route: { via: 'operator_role', approverTeamMemberId: TEAM_ID },
  };

  it('marks an item routed to this viewer', () => {
    expect(toPhilApprovalInboxRow(routed, TEAM_ID)?.routedToViewer).toBe(true);
  });

  it('does not mark an item routed to someone else', () => {
    expect(toPhilApprovalInboxRow(routed, 'other-member')?.routedToViewer).toBe(false);
  });

  it('does not mark an unrouted item, which belongs to nobody', () => {
    const unrouted = { id: 'wi-8', title: 'x', approval_route: { mode: 'queue_program_drafts' } };
    expect(toPhilApprovalInboxRow(unrouted, TEAM_ID)?.routedToViewer).toBe(false);
  });

  it('claims nothing when the viewer is unknown', () => {
    expect(toPhilApprovalInboxRow(routed, null)?.routedToViewer).toBe(false);
  });
});

describe('approval ranking', () => {
  const approval = (id: string, routedToViewer: boolean, createdAt: string) => ({
    id,
    title: id,
    subtitle: null,
    createdAt,
    routedToViewer,
  });

  it('floats approvals routed to the viewer above the rest, keeping recency inside each group', () => {
    const items = deriveNeedsYouItems({
      philTasks: [],
      suggestedEdits: [],
      deadlines: [],
      approvals: [
        approval('theirs-new', false, '2026-09-04T00:00:00Z'),
        approval('mine-old', true, '2026-01-01T00:00:00Z'),
        approval('mine-new', true, '2026-09-03T00:00:00Z'),
        approval('theirs-old', false, '2026-02-01T00:00:00Z'),
      ],
    });
    expect(items.map((i) => i.id)).toEqual([
      'approval-mine-new',
      'approval-mine-old',
      'approval-theirs-new',
      'approval-theirs-old',
    ]);
  });
});

/**
 * A work item staged straight from a verb reached Phil's resting panel as
 * "Event create / Stage event-create for approval" on 2026-10-09. Prose titles
 * must pass through untouched; only the machine shape is rewritten.
 */
describe('toPhilApprovalInboxRow plain language', () => {
  it('rewrites a verb-shaped title and drops the placeholder description', () => {
    const row = toPhilApprovalInboxRow({
      id: 'w1',
      title: 'Event create',
      description: 'Stage event-create for approval',
    });
    expect(row?.title).toBe('New event drafted');
    expect(row?.subtitle).toBeNull();
  });

  it('handles the other verbs and snake_case nouns', () => {
    expect(toPhilApprovalInboxRow({ id: 'a', title: 'donor_note update' })?.title).toBe(
      'Changes to donor note drafted',
    );
    expect(toPhilApprovalInboxRow({ id: 'b', title: 'Thank-you email send' })?.title).toBe(
      'Thank you email ready to send',
    );
  });

  it('leaves prose titles and real descriptions alone', () => {
    const row = toPhilApprovalInboxRow({
      id: 'w2',
      title: 'Grant application drafted: CalHFA Housing Navigators',
      description: 'Full narrative, budget, and attachments are ready.',
    });
    expect(row?.title).toBe('Grant application drafted: CalHFA Housing Navigators');
    expect(row?.subtitle).toBe('Full narrative, budget, and attachments are ready.');
  });
});
