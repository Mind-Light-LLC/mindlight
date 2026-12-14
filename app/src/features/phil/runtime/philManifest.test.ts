import { describe, expect, it } from 'vitest';
import { FEATURED_SERVICES, WORKSPACE_NAV_ITEMS } from '@features/phil';
import { PHIL_CAPABILITY_BY_MODE, PHIL_MANIFEST_JOBS } from './philManifest.generated';
import { PHIL_JOB_STARTERS } from './philJobCatalog';

describe('philManifest.generated', () => {
  it('defines a default capability for every shell nav id (featured + workspace)', () => {
    const ids = [...FEATURED_SERVICES.map((s) => s.id), ...WORKSPACE_NAV_ITEMS.map((w) => w.id)];
    for (const id of ids) {
      expect(PHIL_CAPABILITY_BY_MODE[id], `missing capability for nav id "${id}"`).toBeDefined();
      expect(typeof PHIL_CAPABILITY_BY_MODE[id]).toBe('string');
    }
  });

  it('starters in philJobCatalog reference job ids present in the manifest', () => {
    const manifestIds = new Set<string>(PHIL_MANIFEST_JOBS.map((j) => j.id));
    for (const starter of PHIL_JOB_STARTERS) {
      expect(manifestIds.has(starter.id)).toBe(true);
    }
  });

  it('generated starter palette preserves the exact current set (no behavior change)', () => {
    // Regression guard: this is the byte set the hand-written PHIL_V1_JOB_STARTERS
    // produced before it became registry-derived. Adding a new starter chip (e.g.
    // event_creation / program_creation) must be a deliberate change to this list.
    expect(PHIL_JOB_STARTERS.map((s) => s.id)).toEqual([
      'campaign_launch',
      'grant_pursuit_decision',
      'grant_draft_builder',
      'analyze_grant_eligibility',
      'funder_brief',
      'weekly_revenue_review',
    ]);
    // Every starter is fully formed and grouped under a display pack.
    for (const starter of PHIL_JOB_STARTERS) {
      expect(starter.label.length).toBeGreaterThan(0);
      expect(starter.description.length).toBeGreaterThan(0);
      expect(starter.prompt.length).toBeGreaterThan(0);
      expect(starter.pack).toBe('Money In');
      // House style: no em dashes in user-facing starter copy.
      expect(starter.description).not.toContain('—');
      expect(starter.prompt).not.toContain('—');
    }
    // sourceContext is preserved only where the original carried it.
    const byId = Object.fromEntries(PHIL_JOB_STARTERS.map((s) => [s.id, s]));
    expect(byId.campaign_launch.sourceContext).toEqual({ jobId: 'campaign_launch' });
    expect(byId.analyze_grant_eligibility.sourceContext).toEqual({
      jobId: 'analyze_grant_eligibility',
    });
    expect(byId.grant_draft_builder.sourceContext).toBeUndefined();
  });

  it('grant_draft_builder starter carries the expected label and copy', () => {
    const gdb = PHIL_JOB_STARTERS.find((s) => s.id === 'grant_draft_builder');
    expect(gdb?.label).toBe('Grant Draft Builder');
    expect(gdb?.pack).toBe('Money In');
    expect(gdb?.description).toContain('first-pass grant draft');
    expect(gdb?.prompt).toContain('Grant Draft Builder');
  });
});
