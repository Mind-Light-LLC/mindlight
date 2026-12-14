import { describe, expect, it } from 'vitest';
import { deriveHomeBrief } from './homeBrief';
import type { NeedsYouItem } from './needsYouInbox';

/**
 * deriveHomeBrief produces a deterministic, honest summary of the wired inbox.
 * It never fabricates a count: every number traces to an item actually present.
 */

function item(source: NeedsYouItem['source'], id: string): NeedsYouItem {
  return { id: `${source}-${id}`, source, title: id, subtitle: null, targetTab: null, sortKey: 0 };
}

describe('deriveHomeBrief', () => {
  it('reads "all caught up" honestly when nothing is pending', () => {
    const brief = deriveHomeBrief({ items: [], role: 'executive_director' });
    expect(brief.allClear).toBe(true);
    expect(brief.headline).toMatch(/nothing needs you/i);
    expect(brief.headline).toMatch(/caught up/i);
    expect(brief.counts.total).toBe(0);
  });

  it('counts each source and names only the present ones', () => {
    const brief = deriveHomeBrief({
      items: [item('deadline', 'a'), item('deadline', 'b'), item('suggested_edit', 'c')],
      role: 'executive_director',
    });
    expect(brief.allClear).toBe(false);
    expect(brief.counts).toMatchObject({
      deadlines: 2,
      suggestedEdits: 1,
      teammateTasks: 0,
      total: 3,
    });
    expect(brief.headline).toMatch(/2 deadlines ahead/);
    expect(brief.headline).toMatch(/1 suggested edit to review/);
    // It must NOT name an empty source.
    expect(brief.headline).not.toMatch(/teammate/i);
    expect(brief.headline).not.toMatch(/Phil task/);
  });

  it('pluralizes by count and leads with the role label', () => {
    const brief = deriveHomeBrief({ items: [item('phil_task', 'a')], role: 'executive_director' });
    expect(brief.headline).toMatch(/^As executive director,/);
    expect(brief.headline).toMatch(/1 open Phil task\b/);
    expect(brief.headline).not.toMatch(/Phil tasks/);
  });

  it('omits the role lead-in when the role is unknown', () => {
    const brief = deriveHomeBrief({ items: [item('deadline', 'a')], role: null });
    expect(brief.headline).toMatch(/^You have 1 deadline ahead\./);
  });

  /**
   * The regression this pins. `deriveNeedsYouItems` gained the `approval` source
   * (SOURCE_PRIORITY 0) and this function was not updated to match, so an
   * approvals-only inbox counted a non-zero total, skipped the all-clear branch,
   * and built its headline from an empty `parts` array. `joinParts([])` then read
   * `parts[-1]`, rendering "You have  and undefined." One staged Phil action is
   * exactly that state. Caught 2026-09-04 wiring Phil's resting brief.
   */
  it('names approvals, the source that produced "and undefined"', () => {
    const brief = deriveHomeBrief({
      items: [item('approval', 'a'), item('approval', 'b')],
    });
    expect(brief.allClear).toBe(false);
    expect(brief.counts.approvals).toBe(2);
    expect(brief.counts.total).toBe(2);
    expect(brief.headline).toBe('You have 2 actions waiting on the team.');
    expect(brief.headline).not.toMatch(/undefined/);
  });

  /**
   * The false-claim fix. Until 2026-09-04 the headline said "waiting on your
   * approval" about the whole ORG queue. Measured in production the same day:
   * all four pending items were routed to ONE team member, so the sentence was
   * wrong for every other member of that team. "Your" is now licensed only by a
   * route that names the viewer.
   */
  it("separates what is yours from what is the team's", () => {
    const mine = { ...item('approval', 'a'), routedToViewer: true };
    const theirs = { ...item('approval', 'b'), routedToViewer: false };
    const unrouted = item('approval', 'c');
    const brief = deriveHomeBrief({ items: [mine, theirs, unrouted] });
    expect(brief.counts.approvals).toBe(3);
    expect(brief.counts.approvalsForViewer).toBe(1);
    expect(brief.headline).toBe(
      'You have 1 action waiting on your approval and 2 actions waiting on the team.',
    );
  });

  it('never says "your" when nothing is routed to the viewer', () => {
    const brief = deriveHomeBrief({ items: [item('approval', 'a'), item('approval', 'b')] });
    expect(brief.counts.approvalsForViewer).toBe(0);
    expect(brief.headline).toBe('You have 2 actions waiting on the team.');
    expect(brief.headline).not.toMatch(/your approval/);
  });

  it('says only "your" when everything pending is routed to the viewer', () => {
    const mine = { ...item('approval', 'a'), routedToViewer: true };
    const brief = deriveHomeBrief({ items: [mine] });
    expect(brief.headline).toBe('You have 1 action waiting on your approval.');
  });

  it('pluralizes a single approval', () => {
    const brief = deriveHomeBrief({ items: [item('approval', 'a')] });
    // Unrouted, so it is the team's, not yours. The count still reads as one.
    expect(brief.headline).toBe('You have 1 action waiting on the team.');
  });

  it('leads with approvals when other sources are present too', () => {
    const brief = deriveHomeBrief({
      items: [item('deadline', 'a'), item('approval', 'b')],
    });
    // Approvals gate Phil, so they lead, matching SOURCE_PRIORITY. Unrouted, so
    // the clause is the team's, not yours.
    expect(brief.headline).toBe('You have 1 action waiting on the team and 1 deadline ahead.');
  });

  it('reports a loading state without a false all-clear', () => {
    const brief = deriveHomeBrief({ items: [], role: 'executive_director', loading: true });
    expect(brief.allClear).toBe(false);
    expect(brief.headline).toMatch(/checking/i);
  });

  it('joins three sources with commas and a trailing "and"', () => {
    const brief = deriveHomeBrief({
      items: [item('deadline', 'a'), item('teammate', 'b'), item('phil_task', 'c')],
      role: null,
    });
    expect(brief.headline).toMatch(/deadline ahead, 1 task from a teammate and 1 open Phil task/);
  });
});
