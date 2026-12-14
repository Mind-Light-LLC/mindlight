import { describe, expect, it } from 'vitest';
import {
  DONORS_DEFAULT_TAB,
  DONORS_KNOWN_TABS,
  DONORS_RETIRED_HOMES,
  DONORS_RETIRED_TAB_HOMES,
} from './donorsTabGroups';

describe('donorsTabGroups', () => {
  it('routes retired sub-tab ids to their consolidated homes', () => {
    expect(DONORS_RETIRED_HOMES).toEqual({
      briefs: 'directory',
      gifts: 'commitments',
      pledges: 'commitments',
      recurring: 'commitments',
      mailers: 'outreach',
      activity: 'outreach',
    });
    expect(DONORS_RETIRED_TAB_HOMES).toEqual(DONORS_RETIRED_HOMES);
    expect(DONORS_KNOWN_TABS.has('commitments')).toBe(true);
    expect(DONORS_KNOWN_TABS.has('outreach')).toBe(true);
    expect(DONORS_DEFAULT_TAB).toBe('today');
  });
});
