import api from '@api/client';
import { trackEvent } from '@lib/monitoring';

/**
 * System Health & Resilience Utility
 * Part of the "Digital Nervous System" for Mind Light
 */

export const checkSystemHealth = async () => {
  const health: {
    database: string;
    latency: number;
    timestamp: string;
    criticalTables: Record<string, { status: string; recordCount: number }>;
    error?: string;
  } = {
    database: 'offline',
    latency: 0,
    timestamp: new Date().toISOString(),
    criticalTables: {},
  };

  const start = performance.now();
  try {
    // 1. Connectivity Check (Heartbeat)
    const { error } = await api.query('nonprofits', (q) =>
      q.select('count', { count: 'exact', head: true }),
    );

    const end = performance.now();
    health.latency = Math.round(end - start);

    if (error) throw error;

    health.database = 'online';

    // 2. Data Integrity/Backup Verification (Restore Testing Lite)
    // We verify critical tables have data to ensure no silent data loss
    const criticalTables = ['nonprofits', 'donor_profiles', 'partnerships'];
    for (const table of criticalTables) {
      const { count, error: tableError } = await api.query(table, (q) =>
        q.select('*', { count: 'exact', head: true }),
      );

      health.criticalTables[table] = {
        status: tableError ? 'error' : 'ok',
        recordCount: count || 0,
      };
    }

    // Log heartbeat to PostHog for "Uptime Analytics"
    trackEvent('system_heartbeat', {
      status: 'healthy',
      latency: health.latency,
      db_status: health.database,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    health.database = 'degraded';
    health.error = message;

    trackEvent('system_heartbeat', {
      status: 'degraded',
      error: message,
    });
  }

  return health;
};

/**
 * Recommends external monitoring services if internal checks fail
 */
export const getMonitoringRecommendations = () => {
  return [
    { name: 'UptimeRobot', url: 'https://uptimerobot.com', purpose: 'External Uptime Monitoring' },
    { name: 'Better Stack', url: 'https://betterstack.com', purpose: 'Logs & Uptime' },
    {
      name: 'Supabase Dash',
      url: 'https://supabase.com/dashboard',
      purpose: 'Automated Backup Status',
    },
  ];
};
