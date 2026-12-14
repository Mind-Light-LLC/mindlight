/**
 * Public platform status. Backed by the status-public Edge function, whose
 * `snapshot` action is intentionally unauthenticated so the page works for a
 * signed-out visitor during an outage.
 */
import api from '@api/client';

export type ComponentStatus = 'operational' | 'degraded' | 'outage' | 'unknown';

export type StatusComponent = {
  slug: string;
  name: string;
  description: string;
  sort_order: number;
};

export type StatusCheck = {
  slug: string;
  status: ComponentStatus;
  latencyMs: number | null;
  note: string;
};

export type StatusUptimeDay = {
  component_slug: string;
  /** ISO date, `YYYY-MM-DD`. */
  day: string;
  /** Null means the day was never sampled. Never render null as 100. */
  uptime_pct: number | null;
  sample_count: number;
};

export type StatusIncidentSeverity = 'maintenance' | 'degraded' | 'partial_outage' | 'major_outage';

export type StatusIncident = {
  id: string;
  title: string;
  summary: string;
  severity: StatusIncidentSeverity;
  status: 'investigating' | 'identified' | 'monitoring' | 'resolved';
  component_slugs: string[];
  started_at: string;
  resolved_at: string | null;
};

export type StatusSnapshot = {
  checkedAt: string;
  components: StatusComponent[];
  checks: StatusCheck[];
  uptime: StatusUptimeDay[];
  incidents: StatusIncident[];
  uptimeWindowDays: number;
};

export const statusPublicApi = {
  /** One round trip for everything the page renders. */
  snapshot: async (): Promise<StatusSnapshot> => {
    const { data, error } = await api.invoke('status-public', { action: 'snapshot' });
    if (error) throw error;
    return data as StatusSnapshot;
  },
};
