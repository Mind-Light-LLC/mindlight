import { beforeEach, describe, expect, it } from 'vitest';
import {
  CONNECTED_TOOLS_STORAGE_KEY,
  computeFunctionalSplit,
  countWordCapitalized,
  extractWebsiteDomain,
  formatEinDisplay,
  readConnectedToolsFromStorage,
  resolveDayOneViewModel,
} from './dayOneHomeData';

describe('dayOneHomeData', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('formats 9-digit EINs with a hyphen and falls back to Harborlight EIN', () => {
    expect(formatEinDisplay('943184920')).toBe('94-3184920');
    expect(formatEinDisplay('94-3184920')).toBe('94-3184920');
    expect(formatEinDisplay('')).toBe('94-3184920');
  });

  it('extracts clean website domains without protocol or www', () => {
    expect(extractWebsiteDomain('https://www.harborlightyouth.org/programs')).toBe(
      'harborlightyouth.org',
    );
    expect(extractWebsiteDomain(null)).toBe('harborlightyouth.org');
  });

  it('computes functional expense percentages from raw 990 lines or defaults to 84/10/6', () => {
    expect(computeFunctionalSplit()).toEqual({
      programPct: 84,
      managementPct: 10,
      fundraisingPct: 6,
    });

    expect(
      computeFunctionalSplit({
        programServiceExpenses: 800000,
        managementGeneralExpenses: 150000,
        fundraisingExpenses: 50000,
      }),
    ).toEqual({
      programPct: 80,
      managementPct: 15,
      fundraisingPct: 5,
    });
  });

  it('reads connected tools from JSON array or comma string in localStorage', () => {
    expect(readConnectedToolsFromStorage()).toEqual([]);

    window.localStorage.setItem(
      CONNECTED_TOOLS_STORAGE_KEY,
      JSON.stringify(['QuickBooks', 'Submittable']),
    );
    expect(readConnectedToolsFromStorage()).toEqual(['quickbooks', 'submittable']);
  });

  it('resolves Day-One view model with no em dashes', () => {
    const vm = resolveDayOneViewModel({
      nonprofit: {
        name: 'Harborlight Youth Arts',
        ein: '943184920',
        city: 'Oakland',
        state: 'CA',
      },
    });
    expect(vm.orgName).toBe('Harborlight Youth Arts');
    expect(countWordCapitalized(vm.programs.length)).toBe('Three');
    expect(vm.philsReadHeadline).toBe(
      'Three programs on $1.19M a year, with 84 cents of every dollar going to programs.',
    );
    expect(vm.subtitleLine).not.toContain('\u2014');
    expect(vm.philsReadHeadline).not.toContain('\u2014');
    expect(vm.philsReadSubtext).not.toContain('\u2014');
  });
});
