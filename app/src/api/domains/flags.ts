import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';

/**
 * Flag it, as the reporter writes and reads it (docs/engineering/FLAG_IT_PROGRAM.md,
 * T421 for the tables, T422 for the insert, T424-trail for the reads and the two
 * RPCs). authenticated holds INSERT on bug_reports on the reporter's columns only,
 * as themselves, into their own organization; SELECT on bug_reports and
 * bug_report_trail under org-scoped RLS; no UPDATE or DELETE, so That fixed it and
 * Still happening go through bug_report_close, and the incident counts through
 * bug_report_incident_counts (counts only, never a name). The row shapes are by
 * hand: the migration is applied on production (verified by object 2026-09-18)
 * but src/types/supabase.ts has not been regenerated since.
 */
export type FlagSeverity = 'stuck' | 'workaround' | 'small' | 'idea';

/** The eight statuses, exactly as bug_reports_status_check and the trail's label check list them. */
export type FlagStatus =
  | 'received'
  | 'seen'
  | 'fixing'
  | 'on_the_way'
  | 'live'
  | 'confirmed'
  | 'reopened'
  | 'quiet_closed';

/** The columns the reporter's trail reads, named so a renamed one fails at query time. */
const FLAG_COLUMNS = 'id, reporter_id, severity, line, status, incident_id, created_at';
const TRAIL_COLUMNS = 'id, report_id, label, note, at';

/**
 * The trail read's own bound, per flag listed. A trail is one line per status
 * change: the first five labels, then about four a reopen cycle, so 24 covers
 * five cycles. Without a named bound `api.query` caps the read at its default
 * (1000 rows) and trims silently; ordered oldest first across every flag, the
 * rows that fall off are the NEWEST lines, which is the current status.
 */
const TRAIL_LINES_PER_FLAG = 24;

export interface BugReportRow {
  id: string;
  reporter_id: string | null;
  severity: FlagSeverity;
  line: string;
  status: FlagStatus;
  incident_id: string | null;
  created_at: string;
}

export interface BugReportTrailRow {
  id: number;
  report_id: string;
  label: FlagStatus;
  /** Only the quiet close writes one, saying it is not a confirmation. */
  note: string | null;
  at: string;
}

export interface FlagWithTrail {
  flag: BugReportRow;
  trail: BugReportTrailRow[];
}

/** What bug_report_incident_counts returns: how many flags and organizations, and where the incident stands. */
export interface IncidentCounts {
  report_count: number;
  org_count: number;
  status: string;
}

/** The four codes, exactly as bug_reports_severity_check lists them. */
const FLAG_SEVERITIES: ReadonlyArray<FlagSeverity> = ['stuck', 'workaround', 'small', 'idea'];

/** bug_reports_line_check: 1 to 500 characters after trimming. */
export const FLAG_LINE_MAX = 500;

export interface CreateFlagInput {
  nonprofitId: string;
  reporterId: string;
  severity: FlagSeverity;
  line: string;
  evidence: Record<string, unknown>;
  creditOptIn: boolean;
}

/** Exactly the columns the authenticated INSERT grant names (T421). */
interface FlagInsertRow {
  nonprofit_id: string;
  reporter_id: string;
  severity: FlagSeverity;
  line: string;
  evidence: Record<string, unknown>;
  credit_opt_in: boolean;
}

/**
 * `api.query` selects before the builder runs, so an insert cannot chain on it.
 * The write goes through the raw client with the table as a literal (schema:gate
 * reads literals only), narrowed to this one call shape because the generated
 * Database type does not carry the table yet.
 */
interface FlagsWriteClient {
  from(table: 'bug_reports'): {
    insert(row: FlagInsertRow): {
      select(columns: 'id'): {
        single(): Promise<{ data: { id: string } | null; error: Error | null }>;
      };
    };
  };
}

const refuse = (message: string): ApiResponse<{ id: string }> => ({
  data: null,
  error: new Error(message),
});

export const flagsApi = {
  /** One flag, as the signed-in reporter, into their own organization. */
  createFlag: async (input: CreateFlagInput): Promise<ApiResponse<{ id: string }>> => {
    const line = input.line.trim();
    if (!input.reporterId) return refuse('Not signed in');
    if (!input.nonprofitId) return refuse('Pick an organization first');
    if (!line) return refuse('Say what happened first');
    if (line.length > FLAG_LINE_MAX) return refuse(`Keep it under ${FLAG_LINE_MAX} characters`);
    if (!FLAG_SEVERITIES.includes(input.severity)) return refuse('Pick how bad it is');
    const res = await (api.supabase as unknown as FlagsWriteClient)
      .from('bug_reports')
      .insert({
        nonprofit_id: input.nonprofitId,
        reporter_id: input.reporterId,
        severity: input.severity,
        line,
        evidence: input.evidence,
        credit_opt_in: input.creditOptIn,
      })
      .select('id')
      .single();
    return { data: res.data, error: res.error };
  },

  /** The organization's flags, newest first, each with its trail oldest first. */
  listMyFlags: async (nonprofitId: string, limit = 100): Promise<ApiResponse<FlagWithTrail[]>> => {
    const flags = (await api.query('bug_reports', (q) =>
      q
        .select(FLAG_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(limit),
    )) as ApiResponse<BugReportRow[]>;
    if (flags.error) return { data: null, error: flags.error };
    const rows = flags.data ?? [];
    if (rows.length === 0) return { data: [], error: null };
    const ids = rows.map((r) => r.id);
    // `at` defaults to now(), which is transaction-stable, so `id` (an identity
    // column, insertion order) breaks a tie between lines stamped together.
    const trail = (await api.query('bug_report_trail', (q) =>
      q
        .select(TRAIL_COLUMNS)
        .in('report_id', ids)
        .order('at', { ascending: true })
        .order('id', { ascending: true })
        .limit(limit * TRAIL_LINES_PER_FLAG),
    )) as ApiResponse<BugReportTrailRow[]>;
    if (trail.error) return { data: null, error: trail.error };
    const byReport = new Map<string, BugReportTrailRow[]>();
    for (const step of trail.data ?? []) {
      byReport.set(step.report_id, [...(byReport.get(step.report_id) ?? []), step]);
    }
    return {
      data: rows.map((flag) => ({ flag, trail: byReport.get(flag.id) ?? [] })),
      error: null,
    };
  },

  /** That fixed it (true) or Still happening (false). Only the reporter may call it. */
  closeFlag: (id: string, confirmed: boolean): Promise<ApiResponse<null>> =>
    api.rpc('bug_report_close', { p_report_id: id, p_confirmed: confirmed }) as Promise<
      ApiResponse<null>
    >,

  /**
   * The counts on the incident this flag joined, or null while it has none
   * (the function returns no row then). Never a name: the function reads
   * public.incidents, which carries no organization column.
   */
  incidentCounts: async (id: string): Promise<ApiResponse<IncidentCounts | null>> => {
    const res = (await api.rpc('bug_report_incident_counts', { p_report_id: id })) as ApiResponse<
      IncidentCounts[]
    >;
    if (res.error) return { data: null, error: res.error };
    return { data: res.data?.[0] ?? null, error: null };
  },
};
