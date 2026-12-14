import { describe, expect, it } from 'vitest';
import { WORKSPACE_SIGNUP_PATH, buildClaimPath, toClaimLandingPick } from './claimFlow';

describe('buildClaimPath (the onboarding chain, not /claim)', () => {
  // Claiming from the map used to land on the create-account persona picker,
  // one screen away from the org the user had just chosen. It goes straight
  // into the chain now, and this is the assertion that keeps it there.
  it('points at the onboarding chain', () => {
    expect(WORKSPACE_SIGNUP_PATH).toBe('/onboarding');
    expect(buildClaimPath()).toBe('/onboarding');
  });

  it('maps source and status onto the chain query params', () => {
    expect(buildClaimPath({ source: 'pricing', status: 'pending' })).toBe(
      '/onboarding?source=pricing&onboarding_status=pending',
    );
  });
});

describe('toClaimLandingPick', () => {
  const row = {
    id: 'np-1',
    name: 'Rivertown Youth Collective',
    ein: '00-0000000',
    category: 'Youth Development',
    description: 'After-school programs',
    website_url: 'https://rivertownyouth.org',
    logo_url: 'https://cdn.example/logo.png',
    owner_id: null,
    ntee_code: 'O20',
    location: { city: 'Portland', state: 'OR', address: '128 River Street', zip: '97201' },
  };

  it('carries the org a visitor clicked claim on', () => {
    expect(toClaimLandingPick(row)).toEqual({
      id: 'np-1',
      name: 'Rivertown Youth Collective',
      ein: '00-0000000',
      city: 'Portland',
      state: 'OR',
      address: '128 River Street',
      zip: '97201',
      category: 'Youth Development',
      description: 'After-school programs',
      logo_url: 'https://cdn.example/logo.png',
      website_url: 'https://rivertownyouth.org',
      owner_id: null,
      source: 'mindlight',
      is_verified: false,
      total_revenue: null,
      ntee_code: 'O20',
    });
  });

  // 'mindlight' is what sends provisioning down the link-an-existing-row path.
  // Any other value would try to provision a fresh workspace from the EIN.
  it('always reports the Mind Light directory as the source', () => {
    expect(toClaimLandingPick({ id: 'np-1', name: 'X', source: 'irs' })?.source).toBe('mindlight');
  });

  // An owned row ends the chain in a join request instead of a new workspace,
  // so dropping owner_id here would hand a second workspace to a stranger.
  it('carries owner_id through', () => {
    expect(toClaimLandingPick({ ...row, owner_id: 'user-9' })?.owner_id).toBe('user-9');
  });

  it('prefers flat columns and falls back to the location jsonb', () => {
    const flat = toClaimLandingPick({ ...row, city: 'Salem', state: 'OR' });
    expect(flat?.city).toBe('Salem');
    expect(flat?.address).toBe('128 River Street');
  });

  it('reads a location stored as a plain address string', () => {
    const pick = toClaimLandingPick({ ...row, location: '128 River Street, Portland' });
    expect(pick?.address).toBe('128 River Street, Portland');
    expect(pick?.city).toBe('');
  });

  it('falls back to issue for the description and annual_revenue for the total', () => {
    const pick = toClaimLandingPick({
      ...row,
      description: '',
      issue: 'Youth homelessness',
      annual_revenue: 250000,
    });
    expect(pick?.description).toBe('Youth homelessness');
    expect(pick?.total_revenue).toBe(250000);
  });

  // Null means "open the chain on its search step", the behavior before any of
  // this. A half-identified org must never reach the confirm screen.
  it.each([
    ['nothing', null],
    ['no id', { name: 'Rivertown' }],
    ['no name', { id: 'np-1' }],
  ])('returns null for %s', (_label, input) => {
    expect(toClaimLandingPick(input)).toBeNull();
  });
});
