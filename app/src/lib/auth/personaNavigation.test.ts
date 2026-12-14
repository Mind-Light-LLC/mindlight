import { describe, expect, it } from 'vitest';
import { hasDashboardWorkspace, resolvePublicPersonaCTAs } from './personaNavigation';

describe('resolvePublicPersonaCTAs', () => {
  it('shows get started when signed out', () => {
    const cta = resolvePublicPersonaCTAs({ user: null, profile: null, profileLoading: false });
    expect(cta.primaryLabel).toBe('Get started');
    expect(cta.primaryHref).toBe('/login');
  });

  it('shows dashboard CTA for nonprofit admin', () => {
    const cta = resolvePublicPersonaCTAs({
      user: { id: 'u1' },
      profile: { user_type: 'nonprofit_admin', nonprofit_id: 'np-1' },
      profileLoading: false,
    });
    expect(cta.primaryHref).toBe('/dashboard/np-1');
  });

  it('sends donors to the dashboard door (giving parked until the map view returns)', () => {
    const cta = resolvePublicPersonaCTAs({
      user: { id: 'u1' },
      profile: { user_type: 'donor', nonprofit_id: null },
      profileLoading: false,
    });
    expect(cta.primaryLabel).toBe('Go to dashboard');
    expect(cta.primaryCompactLabel).toBe('My dashboard');
    expect(cta.primaryAction).toBe('link');
    expect(cta.primaryHref).toBe('/dashboard');
  });

  it('shows the funding desk link for funder intent with no workspace', () => {
    const cta = resolvePublicPersonaCTAs({
      user: { id: 'u1' },
      profile: { user_type: 'donor', nonprofit_id: null, account_intent: 'funder' },
      profileLoading: false,
    });
    expect(cta.primaryLabel).toBe('Funding desk');
    expect(cta.primaryAction).toBe('link');
    expect(cta.primaryHref).toBe('/funder');
  });

  it('lets an active workspace win over funder intent', () => {
    const cta = resolvePublicPersonaCTAs({
      user: { id: 'u1' },
      profile: {
        user_type: 'donor',
        nonprofit_id: null,
        account_intent: 'funder',
        workspaceAccess: { accessState: 'active_admin', nonprofitId: 'np-7' },
      },
      profileLoading: false,
    });
    expect(cta.primaryHref).toBe('/dashboard/np-7');
    expect(cta.primaryLabel).toBe('Go to dashboard');
  });

  it('never links the public nav to the admin console, even for platform_admin', () => {
    const cta = resolvePublicPersonaCTAs({
      user: { id: 'u1' },
      profile: { user_type: 'platform_admin', nonprofit_id: null },
      profileLoading: false,
    });
    expect(cta.primaryHref).not.toBe('/admin');
    expect(cta.secondaryHref).not.toBe('/admin');
    expect(cta.primaryLabel).toBe('Go to dashboard');
    expect(cta.primaryHref).toBe('/dashboard');
  });

  it('links the homepage pill straight to the workspace for a platform admin with a profile link', () => {
    const cta = resolvePublicPersonaCTAs({
      user: { id: 'u1' },
      profile: {
        user_type: 'platform_admin',
        nonprofit_id: 'mind-light-test-nonprofit',
        workspaceAccess: {
          accessState: 'platform_admin',
          identityType: 'platform_admin',
          nonprofitId: null,
        },
      },
      profileLoading: false,
    });
    expect(cta.primaryLabel).toBe('Go to dashboard');
    expect(cta.primaryHref).toBe('/dashboard/mind-light-test-nonprofit');
  });

  it('routes platform_admin with funder intent to the funding desk, not /admin', () => {
    const cta = resolvePublicPersonaCTAs({
      user: { id: 'u1' },
      profile: { user_type: 'platform_admin', nonprofit_id: null, account_intent: 'funder' },
      profileLoading: false,
    });
    expect(cta.primaryLabel).toBe('Go to dashboard');
    expect(cta.primaryHref).toBe('/dashboard');
  });

  it('exposes the compact dashboard label on the workspace branch', () => {
    const cta = resolvePublicPersonaCTAs({
      user: { id: 'u1' },
      profile: { user_type: 'nonprofit_admin', nonprofit_id: 'np-1' },
      profileLoading: false,
    });
    expect(cta.primaryCompactLabel).toBe('My dashboard');
  });
});

describe('hasDashboardWorkspace', () => {
  it('returns true for active workspace member', () => {
    expect(
      hasDashboardWorkspace({
        user_type: 'donor',
        workspaceAccess: { accessState: 'active_member', nonprofitId: 'np-2' },
      }),
    ).toBe(true);
  });
});
