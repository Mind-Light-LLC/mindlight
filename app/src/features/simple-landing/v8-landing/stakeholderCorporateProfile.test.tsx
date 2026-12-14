import { describe, expect, it } from 'vitest';
import { buildCorporateProfile } from './stakeholderCorporateProfile';

describe('stakeholderCorporateProfile', () => {
  it('builds a valid V8 workspace profile for Corporate CSR partners', () => {
    const corp = buildCorporateProfile();
    expect(corp.orgName).toBeTruthy();
    expect(corp.railItems.length).toBeGreaterThanOrEqual(4);
    expect(corp.rooms[0].modules.length).toBeGreaterThanOrEqual(3);
  });
});
