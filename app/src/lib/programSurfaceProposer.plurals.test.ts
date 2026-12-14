import { describe, expect, it } from 'vitest';
import { proposeProgramSurface } from './programSurfaceProposer';

/**
 * The proposer matched whole singular words by substring, so a program that
 * described itself in the plural matched nothing.
 *
 * The live "School Pantry Program" reads "On-campus pantries at partner schools
 * so families can pick up groceries". "pantries" does not contain "pantry" and
 * "groceries" does not contain "grocery", so a literal food pantry scored ZERO
 * food keywords and fell through to "Quick links: a simple starting point you
 * can build on." The one mechanism that makes the workspace fit a program was
 * broken on the most ordinary way a person writes a sentence.
 *
 * Keywords are stems now. These pin the real descriptions.
 */

const LIVE_SCHOOL_PANTRY =
  'On-campus pantries at partner schools so families can pick up groceries at drop-off and pick-up.';

function propose(description: string, category?: string) {
  let n = 0;
  return proposeProgramSurface({
    description,
    category,
    makeId: () => `m${(n += 1)}`,
  });
}

const types = (r: ReturnType<typeof propose>) => r.surface.modules.map((m) => m.type);

describe('the tool proposer reads plurals', () => {
  it('gives the live School Pantry Program real tools, not Quick links', () => {
    const t = types(propose(LIVE_SCHOOL_PANTRY));
    expect(t).toContain('inventory_catalog');
    expect(t).toContain('field_sites');
    expect(t).not.toContain('quick_links');
  });

  it('matches pantries, groceries, supplies and volunteers in the plural', () => {
    expect(types(propose('We hand out groceries.'))).toContain('inventory_catalog');
    expect(types(propose('We run two pantries.'))).toContain('inventory_catalog');
    expect(types(propose('We track supplies.'))).toContain('inventory_catalog');
    expect(types(propose('Volunteers cover shifts.'))).toContain('volunteer_shifts');
  });

  it('treats a school or campus as a site the program serves', () => {
    expect(types(propose('We operate at three partner schools.'))).toContain('field_sites');
    expect(types(propose('On-campus delivery.'))).toContain('field_sites');
  });

  it('still falls back to Quick links when a description says nothing usable', () => {
    expect(types(propose('We help.'))).toEqual(['quick_links']);
  });

  it('adds the category tools when the caller passes a resolved key', () => {
    // The workspace passes `resolveCategoryKey(...)`, not the raw column, because
    // an imported row stores the LABEL ("Child Hunger") and no hint key matched it.
    const t = types(propose('We help.', 'food'));
    expect(t).toContain('inventory_catalog');
    expect(t).not.toContain('quick_links');
  });
});
