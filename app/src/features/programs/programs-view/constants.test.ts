import { describe, expect, it } from 'vitest';
import {
  PROGRAM_BAR_TAB_GROUPS,
  PROGRAM_OFF_NAV_IDS,
  PROGRAM_RETIRED_TAB_HOMES,
  PROGRAM_TAB_GROUPS,
} from './constants';

/**
 * The collapse and reshape contract.
 *
 * `PROGRAM_TAB_GROUPS` retains `campaigns` and `import` for Phil deep-link
 * resolution (`workspaceRegistry.navigable.test.ts` and `campaignsGroup.test.ts`),
 * while `PROGRAM_BAR_TAB_GROUPS` is the visible bar (`Programs | Beneficiaries`,
 * with `Workspaces | Templates` under `Programs` and `Enrolled` under `Beneficiaries`).
 */

const programs = PROGRAM_TAB_GROUPS.find((g) => g.id === 'programs');
const beneficiaries = PROGRAM_TAB_GROUPS.find((g) => g.id === 'beneficiaries');

describe('Programs tab bar', () => {
  it('keeps only the two genuinely org-level destinations under Programs', () => {
    expect(programs?.children.map((c) => c.id)).toEqual(['directory', 'templates']);
  });

  it('does not re-add the per-program editors', () => {
    const ids = programs?.children.map((c) => c.id) ?? [];
    for (const moved of ['forms', 'campaigns', 'outcomes', 'budgets']) {
      expect(ids).not.toContain(moved);
    }
  });

  it('retains enrolled and import in PROGRAM_TAB_GROUPS for navigable targets', () => {
    expect(beneficiaries?.children.map((c) => c.id)).toEqual(['enrolled', 'import']);
  });

  it('exposes a visible bar copy with Programs and Beneficiaries (Enrolled only)', () => {
    expect(PROGRAM_BAR_TAB_GROUPS.map((g) => g.id)).toEqual(['programs', 'beneficiaries']);
    expect(PROGRAM_BAR_TAB_GROUPS[0].children.map((c) => c.id)).toEqual(['directory', 'templates']);
    expect(PROGRAM_BAR_TAB_GROUPS[1].children.map((c) => c.id)).toEqual(['enrolled']);
    expect(PROGRAM_RETIRED_TAB_HOMES.import).toBe('enrolled');
    expect(PROGRAM_OFF_NAV_IDS).toContain('campaigns');
  });

  it('every remaining tab explains itself on hover', () => {
    for (const group of PROGRAM_TAB_GROUPS) {
      for (const child of group.children) {
        expect(child.utility, `${child.id} has no hover copy`).toBeTruthy();
      }
    }
  });
});
