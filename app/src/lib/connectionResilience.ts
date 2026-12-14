/**
 * CONNECTION RESILIENCE MODULE
 *
 * A robust system to ensure the Mind Light platform never shows
 * connection errors unless absolutely necessary. Implements:
 *
 * 1. Smart retry logic with exponential backoff + jitter
 * 2. Connection health monitoring with heartbeat
 * 3. Optional localStorage cache for other resilient fetches (discovery map list is not persisted)
 * 4. Event-based connection status broadcasting
 * 5. Automatic background recovery
 * 6. Circuit breaker pattern to prevent cascade failures
 */

import { supabase, isSupabaseConfigured } from './supabaseClient';

// ═══════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════

const CONFIG = {
  // Retry settings
  MAX_RETRIES: 5,
  INITIAL_DELAY_MS: 500,
  MAX_DELAY_MS: 30000,
  BACKOFF_MULTIPLIER: 2,

  // Health check settings
  HEARTBEAT_INTERVAL_MS: 60000, // 1 minute
  HEALTH_CHECK_TIMEOUT_MS: 5000,

  // Default key for generic `executeWithResilience` / tests (not used for the map nonprofit list)
  CACHE_KEY: 'mindlight_resilience_default',
  CACHE_MAX_AGE_MS: 24 * 60 * 60 * 1000, // 24 hours

  // Circuit breaker
  CIRCUIT_BREAKER_THRESHOLD: 5,
  CIRCUIT_BREAKER_RESET_MS: 60000, // 1 minute
};

// ═══════════════════════════════════════════════════════════════════════════
// CONNECTION STATUS MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════

export const ConnectionStatus = {
  CONNECTED: 'connected',
  DEGRADED: 'degraded',
  OFFLINE: 'offline',
  RECOVERING: 'recovering',
};

let currentStatus = ConnectionStatus.CONNECTED;
let consecutiveFailures = 0;
let circuitBreakerOpen = false;
let circuitBreakerResetTimeout = null;
let heartbeatInterval = null;

/**
 * Get current connection status
 */
export const getConnectionStatus = () => currentStatus;

/**
 * Broadcast connection status change to all listeners
 */
const broadcastStatus = (status, details = {}) => {
  currentStatus = status;
  window.dispatchEvent(
    new CustomEvent('connection-status-change', {
      detail: { status, ...details },
    }),
  );

  // Log for debugging
  console.log(`🔌 Connection Status: ${status}`, details); // pre-commit-guard-allow
};

// ═══════════════════════════════════════════════════════════════════════════
// SMART RETRY WITH EXPONENTIAL BACKOFF + JITTER
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Calculate delay with exponential backoff and random jitter
 * Jitter prevents thundering herd when many clients retry simultaneously
 */
const calculateDelay = (attempt) => {
  const exponentialDelay = CONFIG.INITIAL_DELAY_MS * Math.pow(CONFIG.BACKOFF_MULTIPLIER, attempt);
  const cappedDelay = Math.min(exponentialDelay, CONFIG.MAX_DELAY_MS);
  // Add ±25% jitter
  const jitter = cappedDelay * 0.25 * (Math.random() * 2 - 1);
  return Math.round(cappedDelay + jitter);
};

/**
 * Execute a function with smart retry logic
 * @param {Function} fn - Async function to execute
 * @param {Object} options - Configuration options
 * @returns {Promise<{data: any, fromCache: boolean, error: Error|null}>}
 */
export type ResilienceExecuteOptions = {
  maxRetries?: number;
  onRetry?: ((attempt: number, err: unknown) => void) | null;
  useCache?: boolean;
  cacheKey?: string;
};

export const executeWithResilience = async (fn, options: ResilienceExecuteOptions = {}) => {
  const { maxRetries = CONFIG.MAX_RETRIES, onRetry = null } = options;

  const useCache = options.useCache !== false;
  const cacheKey = useCache
    ? options.cacheKey != null && options.cacheKey !== ''
      ? options.cacheKey
      : CONFIG.CACHE_KEY
    : null;

  // Check circuit breaker
  if (circuitBreakerOpen) {
    console.warn('⚡ Circuit breaker open - using cached data');
    if (useCache && cacheKey) {
      const cached = getCachedData(cacheKey);
      if (cached) {
        return { data: cached, fromCache: true, error: null };
      }
    }
    throw new Error('Circuit breaker open and no cached data available');
  }

  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await fn();

      // Success! Reset failure counter and cache the result
      consecutiveFailures = 0;
      broadcastStatus(ConnectionStatus.CONNECTED);

      if (useCache && result != null && cacheKey) {
        setCachedData(cacheKey, result);
      }

      return { data: result, fromCache: false, error: null };
    } catch (error) {
      lastError = error;
      consecutiveFailures++;

      console.warn(`🔄 Attempt ${attempt + 1}/${maxRetries + 1} failed:`, error.message);

      // Check if we should trip the circuit breaker
      if (consecutiveFailures >= CONFIG.CIRCUIT_BREAKER_THRESHOLD) {
        tripCircuitBreaker();
      }

      // If there are more retries, wait and try again
      if (attempt < maxRetries) {
        const delay = calculateDelay(attempt);
        broadcastStatus(ConnectionStatus.DEGRADED, {
          attempt: attempt + 1,
          nextRetryMs: delay,
        });

        if (onRetry) {
          onRetry(attempt + 1, delay);
        }

        await sleep(delay);
      }
    }
  }

  // All retries failed - try to return cached data
  broadcastStatus(ConnectionStatus.OFFLINE, { error: lastError?.message });

  if (useCache && cacheKey) {
    const cached = getCachedData(cacheKey);
    if (cached) {
      console.log('📦 Returning cached data after all retries failed'); // pre-commit-guard-allow
      return { data: cached, fromCache: true, error: lastError };
    }
  }

  // No cache available - throw the error
  throw lastError;
};

// ═══════════════════════════════════════════════════════════════════════════
// CIRCUIT BREAKER
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Trip the circuit breaker to prevent cascade failures
 */
const tripCircuitBreaker = () => {
  if (circuitBreakerOpen) return;

  console.warn('⚡ Circuit breaker TRIPPED - preventing further requests');
  circuitBreakerOpen = true;

  // Schedule circuit breaker reset
  circuitBreakerResetTimeout = setTimeout(() => {
    console.log('⚡ Circuit breaker RESET - allowing requests'); // pre-commit-guard-allow
    circuitBreakerOpen = false;
    consecutiveFailures = 0;
    broadcastStatus(ConnectionStatus.RECOVERING);
  }, CONFIG.CIRCUIT_BREAKER_RESET_MS);
};

/**
 * Manually reset the circuit breaker (for user-triggered retry)
 */
export const resetCircuitBreaker = () => {
  if (circuitBreakerResetTimeout) {
    clearTimeout(circuitBreakerResetTimeout);
  }
  circuitBreakerOpen = false;
  consecutiveFailures = 0;
  broadcastStatus(ConnectionStatus.RECOVERING);
  console.log('⚡ Circuit breaker manually RESET'); // pre-commit-guard-allow
};

// ═══════════════════════════════════════════════════════════════════════════
// PERSISTENT CACHE (localStorage)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Cache data to localStorage with timestamp (best-effort; skipped on quota / disabled storage).
 */
const setCachedData = (key, data) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    localStorage.setItem(`${key}_ts`, Date.now().toString());
    const n = Array.isArray(data) ? data.length : 1;
    console.log(`💾 Cached ${n} items to localStorage`); // pre-commit-guard-allow
  } catch (error) {
    if (import.meta.env.DEV) {
      console.debug('Skip localStorage cache:', (error && error.message) || error);
    }
  }
};

/** One-time: remove legacy map nonprofit list blobs (no longer used; avoids QuotaExceeded noise). */
export const clearNonprofitListLocalStorageLegacy = () => {
  if (typeof localStorage === 'undefined') return;
  try {
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('mindlight_nonprofits_cache')) toRemove.push(k);
    }
    for (const k of toRemove) {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
};

/**
 * Get cached data from localStorage if not expired
 */
export const getCachedData = (key = CONFIG.CACHE_KEY) => {
  try {
    const data = localStorage.getItem(key);
    const timestamp = localStorage.getItem(`${key}_ts`);

    if (!data || !timestamp) return null;

    const age = Date.now() - parseInt(timestamp, 10);
    if (age > CONFIG.CACHE_MAX_AGE_MS) {
      console.log('📦 Cache expired, clearing...'); // pre-commit-guard-allow
      localStorage.removeItem(key);
      localStorage.removeItem(`${key}_ts`);
      return null;
    }

    const parsed = JSON.parse(data);
    console.log(
      // pre-commit-guard-allow
      `📦 Retrieved ${Array.isArray(parsed) ? parsed.length : 1} items from cache (age: ${Math.round(age / 60000)} min)`,
    );
    return parsed;
  } catch (error) {
    console.warn('Failed to read cache:', error.message);
    return null;
  }
};

/**
 * Get cache age in milliseconds
 */
export const getCacheAge = (key = CONFIG.CACHE_KEY) => {
  try {
    const timestamp = localStorage.getItem(`${key}_ts`);
    if (!timestamp) return null;
    return Date.now() - parseInt(timestamp, 10);
  } catch {
    return null;
  }
};

/**
 * Clear the cache
 */
export const clearCache = (key = CONFIG.CACHE_KEY) => {
  try {
    localStorage.removeItem(key);
    localStorage.removeItem(`${key}_ts`);
    console.log('🗑️ Cache cleared'); // pre-commit-guard-allow
  } catch (error) {
    console.warn('Failed to clear cache:', error.message);
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// CONNECTION HEALTH MONITORING
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Quick health check ping to Supabase
 */
export const checkConnectionHealth = async () => {
  if (!isSupabaseConfigured()) return false;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CONFIG.HEALTH_CHECK_TIMEOUT_MS);

    const { error } = await supabase
      .from('nonprofits')
      .select('id')
      .limit(1)
      .abortSignal(controller.signal);

    clearTimeout(timeoutId);

    if (error) {
      broadcastStatus(ConnectionStatus.DEGRADED, { healthCheck: 'failed' });
      return false;
    }

    // If we were offline/degraded, broadcast recovery
    if (currentStatus !== ConnectionStatus.CONNECTED) {
      broadcastStatus(ConnectionStatus.CONNECTED, { healthCheck: 'restored' });
    }

    return true;
  } catch (error) {
    if (error.name === 'AbortError') {
      console.warn('🏥 Health check timed out');
    }
    return false;
  }
};

/**
 * Start background health monitoring
 */
export const startHealthMonitoring = () => {
  if (heartbeatInterval) return;

  // Re-check `window` HERE, not only at module load.
  //
  // The initializer at the bottom of this file checks `typeof window` and then
  // schedules this function 5 SECONDS LATER. That is a check-then-use across a
  // time gap, and the gap is long enough for the assumption to stop holding: in
  // a test run the file finishes, jsdom is torn down, `window` disappears, and
  // the pending timer then fires into a bare Node context. The listener lines
  // below throw `ReferenceError: window is not defined` as an UNCAUGHT
  // exception, which vitest reports while every test still passes, so the run
  // shows 280 files green and exits non-zero anyway. That failed a `cell:land`
  // tests gate on 2026-08-18 with zero failing tests.
  //
  // The same reasoning applies outside tests: any caller in an SSR or worker
  // context hits the identical throw. A function that attaches browser
  // listeners has to establish that it has a browser.
  if (typeof window === 'undefined') return;

  console.log('❤️ Starting connection health monitoring'); // pre-commit-guard-allow

  heartbeatInterval = setInterval(async () => {
    const healthy = await checkConnectionHealth();

    if (!healthy && currentStatus === ConnectionStatus.CONNECTED) {
      broadcastStatus(ConnectionStatus.DEGRADED, { reason: 'heartbeat_failed' });
    }
  }, CONFIG.HEARTBEAT_INTERVAL_MS);

  // Also listen for browser online/offline events
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
};

/**
 * Stop health monitoring
 */
export const stopHealthMonitoring = () => {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
  window.removeEventListener('online', handleOnline);
  window.removeEventListener('offline', handleOffline);
  console.log('❤️ Stopped connection health monitoring'); // pre-commit-guard-allow
};

/**
 * Handle browser coming online
 */
const handleOnline = async () => {
  console.log('🌐 Browser is online, checking connection...'); // pre-commit-guard-allow
  broadcastStatus(ConnectionStatus.RECOVERING);

  // Wait a moment for network to stabilize
  await sleep(1000);

  const healthy = await checkConnectionHealth();
  if (healthy) {
    resetCircuitBreaker();
    broadcastStatus(ConnectionStatus.CONNECTED, { reason: 'back_online' });

    // Trigger a refetch event
    window.dispatchEvent(new CustomEvent('connection-restored'));
  }
};

/**
 * Handle browser going offline
 */
const handleOffline = () => {
  console.log('🌐 Browser is offline'); // pre-commit-guard-allow
  broadcastStatus(ConnectionStatus.OFFLINE, { reason: 'browser_offline' });
};

// ═══════════════════════════════════════════════════════════════════════════
// UTILITY FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ═══════════════════════════════════════════════════════════════════════════
// REACT HOOK: useConnectionStatus
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Hook to subscribe to connection status changes
 * Usage: const { status, isOnline, isDegraded } = useConnectionStatus();
 */
export const useConnectionStatus = () => {
  const [status, setStatus] = React.useState(currentStatus);

  React.useEffect(() => {
    const handler = (e) => setStatus(e.detail.status);
    window.addEventListener('connection-status-change', handler);
    return () => window.removeEventListener('connection-status-change', handler);
  }, []);

  return {
    status,
    isOnline: status === ConnectionStatus.CONNECTED,
    isDegraded: status === ConnectionStatus.DEGRADED,
    isOffline: status === ConnectionStatus.OFFLINE,
    isRecovering: status === ConnectionStatus.RECOVERING,
  };
};

// Import React for the hook
import React from 'react';

// ═══════════════════════════════════════════════════════════════════════════
// INITIALIZATION
// ═══════════════════════════════════════════════════════════════════════════

// Auto-start health monitoring when module loads
if (typeof window !== 'undefined') {
  clearNonprofitListLocalStorageLegacy();
  // Delay start to let the app initialize. Not under vitest: every test that
  // imports `@api` loads this module, and a timer that fires 5 s later logs
  // into whatever is running then. A file that ends near 5 s after import hits
  // vitest's environment teardown, which fails the whole run with
  // `EnvironmentTeardownError: Closing rpc while "onUserConsoleLog" was pending`
  // while every test passes (openingsCard and borrowed, 2026-12-07 to 12-09).
  if (!import.meta.env.VITEST) {
    setTimeout(() => {
      startHealthMonitoring();
    }, 5000);
  }
}
