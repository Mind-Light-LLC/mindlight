import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock external dependencies
vi.mock('@sentry/react', () => ({
  init: vi.fn(),
  captureException: vi.fn(() => 'evt-1'),
  setTag: vi.fn(),
  browserTracingIntegration: vi.fn(),
  replayIntegration: vi.fn(),
  browserProfilingIntegration: vi.fn(),
  captureConsoleIntegration: vi.fn(),
}));

vi.mock('posthog-js', () => ({
  default: {
    init: vi.fn(),
    capture: vi.fn(),
    group: vi.fn(),
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn(),
    set_config: vi.fn(),
  },
}));

import * as Sentry from '@sentry/react';
import posthog from 'posthog-js';
import {
  captureError,
  initMonitoring,
  setAnalyticsConsent,
  setMonitoringOrganization,
  shouldIgnoreMonitoringEvent,
  trackEvent,
} from './monitoring';
import { recordFailedCall, resetFailedCallsForTests } from './monitoringFailedCalls';

describe('monitoring', () => {
  beforeEach(() => vi.clearAllMocks());

  describe('captureError', () => {
    it('should log error when Sentry DSN is not set', () => {
      // Ensure VITE_SENTRY_DSN is falsy for this test
      const originalDsn = import.meta.env.VITE_SENTRY_DSN;
      import.meta.env.VITE_SENTRY_DSN = '';
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const error = new Error('Test error');
      captureError(error, { user: 'test' });
      expect(consoleSpy).toHaveBeenCalledWith('Captured Error (Monitoring Disabled):', error, {
        user: 'test',
      });
      consoleSpy.mockRestore();
      import.meta.env.VITE_SENTRY_DSN = originalDsn;
    });

    it('returns null without a DSN and the event id with one', () => {
      const originalDsn = import.meta.env.VITE_SENTRY_DSN;
      import.meta.env.VITE_SENTRY_DSN = '';
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      expect(captureError(new Error('x'))).toBeNull();
      consoleSpy.mockRestore();

      import.meta.env.VITE_SENTRY_DSN = 'https://example@sentry.io/123';
      expect(captureError(new Error('x'))).toBe('evt-1');
      import.meta.env.VITE_SENTRY_DSN = originalDsn;
    });
  });

  describe('setMonitoringOrganization', () => {
    it('tags the org id in Sentry and binds PostHog group analytics when keys are set', () => {
      const originalDsn = import.meta.env.VITE_SENTRY_DSN;
      const originalPh = import.meta.env.VITE_POSTHOG_KEY;
      import.meta.env.VITE_SENTRY_DSN = '';
      import.meta.env.VITE_POSTHOG_KEY = '';
      setMonitoringOrganization('np-1');
      expect(Sentry.setTag).not.toHaveBeenCalled();
      expect(posthog.group).not.toHaveBeenCalled();

      import.meta.env.VITE_SENTRY_DSN = 'https://example@sentry.io/123';
      import.meta.env.VITE_POSTHOG_KEY = 'phc_test';
      setMonitoringOrganization('np-1', { plan_tier: 'pro', is_demo: false });
      expect(Sentry.setTag).toHaveBeenCalledWith('nonprofit_id', 'np-1');
      expect(posthog.group).toHaveBeenCalledWith('organization', 'np-1', {
        plan_tier: 'pro',
        is_demo: false,
      });

      setMonitoringOrganization('unclaimed-user-dashboard');
      expect(Sentry.setTag).toHaveBeenLastCalledWith('nonprofit_id', undefined);
      expect(posthog.group).toHaveBeenCalledTimes(1);

      setMonitoringOrganization(null);
      expect(Sentry.setTag).toHaveBeenLastCalledWith('nonprofit_id', undefined);
      import.meta.env.VITE_SENTRY_DSN = originalDsn;
      import.meta.env.VITE_POSTHOG_KEY = originalPh;
    });
  });

  describe('trackEvent', () => {
    it('should not throw when PostHog key is not set', () => {
      expect(() => trackEvent('test_event', { key: 'value' })).not.toThrow();
    });
  });

  describe('setAnalyticsConsent', () => {
    it('is a no-op when PostHog key is not set', () => {
      const originalKey = import.meta.env.VITE_POSTHOG_KEY;
      import.meta.env.VITE_POSTHOG_KEY = '';
      setAnalyticsConsent(true);
      expect(posthog.set_config).not.toHaveBeenCalled();
      import.meta.env.VITE_POSTHOG_KEY = originalKey;
    });

    it('upgrades to cookie persistence on consent and reverts to memory on revoke', () => {
      const originalKey = import.meta.env.VITE_POSTHOG_KEY;
      import.meta.env.VITE_POSTHOG_KEY = 'phc_test';

      setAnalyticsConsent(true);
      expect(posthog.set_config).toHaveBeenCalledWith({ persistence: 'localStorage+cookie' });

      setAnalyticsConsent(false);
      expect(posthog.set_config).toHaveBeenCalledWith({ persistence: 'memory' });

      import.meta.env.VITE_POSTHOG_KEY = originalKey;
    });
  });

  describe('shouldIgnoreMonitoringEvent', () => {
    it('filters browser abort noise from monitoring', () => {
      expect(
        shouldIgnoreMonitoringEvent({
          exception: {
            values: [{ type: 'AbortError', value: 'signal is aborted without reason' }],
          },
        }),
      ).toBe(true);
    });

    it('keeps non-abort exceptions for Sentry', () => {
      expect(
        shouldIgnoreMonitoringEvent({
          exception: {
            values: [{ type: 'ReferenceError', value: 'setMessages is not defined' }],
          },
        }),
      ).toBe(false);
    });
  });

  describe('initMonitoring', () => {
    it('drops ignored events in beforeSend', () => {
      const originalDsn = import.meta.env.VITE_SENTRY_DSN;
      import.meta.env.VITE_SENTRY_DSN = 'https://example@sentry.io/123';

      initMonitoring();

      const initConfig = vi.mocked(Sentry.init).mock.calls.at(-1)?.[0];
      expect(initConfig).toBeTruthy();
      expect(
        initConfig.beforeSend({
          exception: {
            values: [{ type: 'AbortError', value: 'signal is aborted without reason' }],
          },
        }),
      ).toBeNull();

      import.meta.env.VITE_SENTRY_DSN = originalDsn;
    });

    it('carries the correlation tags and the failed-call buffer on a sent event', () => {
      const originalDsn = import.meta.env.VITE_SENTRY_DSN;
      const originalDev = import.meta.env.VITE_ENABLE_SENTRY_DEV;
      import.meta.env.VITE_SENTRY_DSN = 'https://example@sentry.io/123';
      // vitest runs as DEV, where beforeSend drops everything unless opted in.
      import.meta.env.VITE_ENABLE_SENTRY_DEV = '1';
      resetFailedCallsForTests();
      recordFailedCall({
        functionName: 'nonprofit-api',
        status: 500,
        correlationId: 'corr-9',
        at: '2026-09-17T00:00:00.000Z',
      });

      initMonitoring();
      const initConfig = vi.mocked(Sentry.init).mock.calls.at(-1)?.[0];
      const sent = initConfig.beforeSend({
        message: 'boom',
        exception: { values: [{ type: 'Error', value: 'boom' }] },
      });
      expect(sent?.tags?.correlation_id).toBe('corr-9');
      expect(typeof sent?.tags?.route).toBe('string');
      expect(sent?.extra?.recent_failed_calls).toHaveLength(1);

      resetFailedCallsForTests();
      import.meta.env.VITE_ENABLE_SENTRY_DEV = originalDev;
      import.meta.env.VITE_SENTRY_DSN = originalDsn;
    });
  });
});
