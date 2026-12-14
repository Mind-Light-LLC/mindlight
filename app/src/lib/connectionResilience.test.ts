import { describe, it, expect, afterEach } from 'vitest';
import {
  ConnectionStatus,
  getConnectionStatus,
  startHealthMonitoring,
  stopHealthMonitoring,
} from './connectionResilience';

// Test only the pure/exported parts that don't depend on window or supabase at import time

describe('connectionResilience', () => {
  describe('ConnectionStatus', () => {
    it('should export all status constants', () => {
      expect(ConnectionStatus.CONNECTED).toBe('connected');
      expect(ConnectionStatus.DEGRADED).toBe('degraded');
      expect(ConnectionStatus.OFFLINE).toBe('offline');
      expect(ConnectionStatus.RECOVERING).toBe('recovering');
    });
  });

  describe('getConnectionStatus', () => {
    it('should return the current connection status', () => {
      const status = getConnectionStatus();
      expect(Object.values(ConnectionStatus)).toContain(status);
    });

    it('should default to CONNECTED', () => {
      expect(getConnectionStatus()).toBe('connected');
    });
  });

  describe('startHealthMonitoring without a window', () => {
    afterEach(() => {
      stopHealthMonitoring();
    });

    /**
     * The regression guard for the 2026-08-18 merge rollback.
     *
     * The module initializer checks `typeof window` and then schedules
     * `startHealthMonitoring` FIVE SECONDS later. In a test run the file has
     * long finished by then, jsdom is torn down, and the pending timer fires
     * into a bare Node context. Before the fix that threw
     * `ReferenceError: window is not defined` as an UNCAUGHT exception: every
     * test still passed, vitest reported 280 files green, and the run exited
     * non-zero anyway, which failed a `cell:land` tests gate with zero failing
     * tests.
     *
     * Deleting the global here reproduces exactly that post-teardown state.
     */
    it('returns quietly instead of throwing when window is gone', () => {
      const saved = globalThis.window;
      // @ts-expect-error deliberately simulating a torn-down / SSR environment
      delete globalThis.window;
      try {
        expect(() => startHealthMonitoring()).not.toThrow();
      } finally {
        globalThis.window = saved;
      }
    });
  });
});
