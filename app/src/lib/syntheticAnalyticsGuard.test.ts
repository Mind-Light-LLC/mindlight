// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@sentry/react', () => ({ init: vi.fn(), setTag: vi.fn(), captureException: vi.fn() }));
vi.mock('posthog-js', () => ({
  default: {
    init: vi.fn(),
    capture: vi.fn(),
    opt_out_capturing: vi.fn(),
    clear_opt_in_out_capturing: vi.fn(),
    set_config: vi.fn(),
  },
}));
vi.mock('@api/domains/auth', () => ({ onAuthStateChangeAuth: vi.fn() }));

import posthog from 'posthog-js';
import { setSyntheticAnalyticsSession } from './monitoring';
import { isSyntheticAccount, startSyntheticAnalyticsGuard } from './syntheticAnalyticsGuard';

type Listener = (event: string, session: { user?: Record<string, unknown> | null } | null) => void;

const fakeAuth = () => {
  let listener: Listener | null = null;
  const unsubscribe = vi.fn();
  const subscribe = vi.fn((callback: Listener) => {
    listener = callback;
    return { data: { subscription: { unsubscribe } } };
  });
  const emit = (event: string, user: Record<string, unknown> | null) =>
    listener?.(event, user ? { user } : null);
  return { subscribe, emit, unsubscribe };
};

const SYNTHETIC_USER = {
  id: 'loop-staff',
  user_metadata: { is_synthetic: true },
  app_metadata: {},
};
const REAL_USER = { id: 'person', user_metadata: { full_name: 'A Person' }, app_metadata: {} };

describe('isSyntheticAccount', () => {
  it('reads the marker the seed scripts write', () => {
    expect(isSyntheticAccount(SYNTHETIC_USER)).toBe(true);
    expect(isSyntheticAccount({ app_metadata: { is_synthetic: true } })).toBe(true);
  });

  it('never treats a real or missing user as synthetic', () => {
    expect(isSyntheticAccount(REAL_USER)).toBe(false);
    expect(isSyntheticAccount({ user_metadata: { is_synthetic: 'true' } })).toBe(false);
    expect(isSyntheticAccount(null)).toBe(false);
    expect(isSyntheticAccount(undefined)).toBe(false);
  });
});

describe('startSyntheticAnalyticsGuard', () => {
  it('reports every signed-in user and ignores signed-out states', () => {
    const auth = fakeAuth();
    const apply = vi.fn();
    const stop = startSyntheticAnalyticsGuard(auth.subscribe, apply);

    auth.emit('INITIAL_SESSION', null);
    expect(apply).not.toHaveBeenCalled();
    auth.emit('SIGNED_IN', SYNTHETIC_USER);
    expect(apply).toHaveBeenLastCalledWith(true);
    auth.emit('SIGNED_OUT', null);
    expect(apply).toHaveBeenCalledTimes(1);
    auth.emit('SIGNED_IN', REAL_USER);
    expect(apply).toHaveBeenLastCalledWith(false);

    stop();
    expect(auth.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe('setSyntheticAnalyticsSession', () => {
  const originalKey = import.meta.env.VITE_POSTHOG_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    import.meta.env.VITE_POSTHOG_KEY = 'phc_test';
  });

  afterEach(() => {
    import.meta.env.VITE_POSTHOG_KEY = originalKey;
  });

  it('a synthetic sign-in stops every PostHog capture in this browser', () => {
    const auth = fakeAuth();
    startSyntheticAnalyticsGuard(auth.subscribe);
    auth.emit('SIGNED_IN', SYNTHETIC_USER);
    expect(posthog.opt_out_capturing).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem('ml_synthetic_analytics_opt_out')).toBe('1');
  });

  it('a real sign-in after a synthetic one counts again', () => {
    setSyntheticAnalyticsSession(true);
    setSyntheticAnalyticsSession(false);
    expect(posthog.clear_opt_in_out_capturing).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem('ml_synthetic_analytics_opt_out')).toBeNull();
  });

  it('a real sign-in never clears an opt-out it did not make', () => {
    setSyntheticAnalyticsSession(false);
    expect(posthog.clear_opt_in_out_capturing).not.toHaveBeenCalled();
    expect(posthog.opt_out_capturing).not.toHaveBeenCalled();
  });

  it('does nothing when PostHog is not configured', () => {
    import.meta.env.VITE_POSTHOG_KEY = '';
    setSyntheticAnalyticsSession(true);
    expect(posthog.opt_out_capturing).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('ml_synthetic_analytics_opt_out')).toBeNull();
  });
});
