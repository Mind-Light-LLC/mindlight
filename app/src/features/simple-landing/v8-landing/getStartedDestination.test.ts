import { describe, expect, it } from 'vitest';
import { resolveGetStartedDestination } from './getStartedDestination';

describe('resolveGetStartedDestination', () => {
  it('routes signed-out visitors to /create-account?type=<door>', () => {
    expect(resolveGetStartedDestination({ userId: null, selectedRole: null })).toBe(
      '/create-account?type=nonprofit',
    );
    expect(resolveGetStartedDestination({ userId: null, selectedRole: 'staff' })).toBe(
      '/create-account?type=nonprofit',
    );
    expect(resolveGetStartedDestination({ userId: null, selectedRole: 'board' })).toBe(
      '/create-account?type=board',
    );
    expect(resolveGetStartedDestination({ userId: null, selectedRole: 'foundations' })).toBe(
      '/create-account?type=foundation',
    );
    expect(resolveGetStartedDestination({ userId: null, selectedRole: 'corporate' })).toBe(
      '/create-account?type=corporate',
    );
    expect(resolveGetStartedDestination({ userId: null, selectedRole: 'donors_volunteers' })).toBe(
      '/create-account?type=donor',
    );
    expect(resolveGetStartedDestination({ userId: null, selectedRole: 'beneficiaries' })).toBe(
      '/create-account?type=beneficiary',
    );
  });

  it('routes signed-in users directly into their workspace', () => {
    expect(
      resolveGetStartedDestination({
        userId: 'u1',
        profile: {
          workspaceAccess: { accessState: 'active_admin', nonprofitId: 'org-1' },
        },
      }),
    ).toBe('/dashboard/org-1');
    expect(
      resolveGetStartedDestination({
        userId: 'u2',
        profile: { user_type: 'staff', nonprofit_id: 'org-2' },
      }),
    ).toBe('/dashboard/org-2');
    expect(
      resolveGetStartedDestination({
        userId: 'u3',
        profile: { user_type: 'donor', account_intent: 'funder' },
      }),
    ).toBe('/funder');
    expect(resolveGetStartedDestination({ userId: 'u4', profileLoading: true })).toBe('/dashboard');
  });
});
