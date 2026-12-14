import { describe, expect, it } from 'vitest';
import { shouldWarmCalendlyOnIdle } from './AppProviders';

describe('shouldWarmCalendlyOnIdle', () => {
  it('enables idle warmup on public marketing pages', () => {
    expect(shouldWarmCalendlyOnIdle('/')).toBe(true);
    expect(shouldWarmCalendlyOnIdle('/pricing')).toBe(true);
    expect(shouldWarmCalendlyOnIdle('/about')).toBe(true);
  });

  it('disables idle warmup across dashboard, auth, recovery, onboarding, status, and funder routes', () => {
    expect(shouldWarmCalendlyOnIdle('/dashboard')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/dashboard/')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/dashboard/org-1')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/manage/org-1')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/login')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/create-account')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/onboarding')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/claim')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/join/invite-1')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/pending-claim')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/access-retry')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/access-pending')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/no-workspace')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/logged-out')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/reset-password')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/auth/oauth/callback')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/status')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/welcome')).toBe(false);
    expect(shouldWarmCalendlyOnIdle('/funder')).toBe(false);
  });
});
