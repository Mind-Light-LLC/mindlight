import { describe, expect, it } from 'vitest';
import { PROGRAM_TAB_GROUPS } from './constants';
import { CAMPAIGN_TAB_GROUPS } from '@features/campaigns';

const group = (id: string) => PROGRAM_TAB_GROUPS.find((g) => g.id === id);

describe('Campaigns is a top-level group in the Programs bar', () => {
  it('sits beside Programs and Beneficiaries, not inside them', () => {
    expect(PROGRAM_TAB_GROUPS.map((g) => g.id)).toEqual(['programs', 'campaigns', 'beneficiaries']);
  });

  it('offers the same destinations the standalone workspace does', () => {
    const here = new Set(group('campaigns')!.children.map((c) => c.id));
    const there = new Set(CAMPAIGN_TAB_GROUPS.flatMap((g) => g.children.map((c) => c.id)));
    // Neither bar may quietly gain or lose a destination the other has.
    expect([...here].sort()).toEqual([...there].sort());
  });

  it('collides with no other tab id in the workspace', () => {
    const ids = PROGRAM_TAB_GROUPS.flatMap((g) => g.children.map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every campaign tab explains itself before you click it', () => {
    for (const child of group('campaigns')!.children) {
      expect(child.utility, `${child.id} needs utility copy`).toBeTruthy();
      expect(child.utility!.length).toBeLessThan(90);
    }
  });

  it('takes the Programs emerald, not the campaigns blue', () => {
    // It is a group in the Programs bar, and the bar reads as one workspace.
    expect(group('campaigns')!.color).toBe(group('programs')!.color);
  });
});
