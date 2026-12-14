import api from '@api/client';

/**
 * Phil's inbox and delivery preferences, the browser half (AO6).
 * `phil_notifications` rows are written only by the service role when background
 * work has something to say; `phil_notify_prefs` holds one row per (org, person)
 * for channels, local quiet hours, IANA timezone, and daily cap
 * (20261012121554_phil_notifications.sql).
 *
 * RLS lets a person read their own notices for an org where they hold a seat,
 * and the column grant lets them change `read_at` and nothing else, so
 * "dismiss" is "mark read". Prefs allow SELECT, INSERT, and UPDATE of the
 * caller's own row on granted columns only, with no DELETE. No user id is
 * passed from the browser: RLS filters on `auth.uid()` and a new prefs row
 * takes `user_id` from its column default.
 */

export type PhilNoticeUrgency = 'info' | 'action' | 'urgent';
export type PhilNoticeSourceKind = 'task_run' | 'work_item' | 'system';

/** Per-channel outcome the server writes, e.g. `{ status: 'sent', at }`. */
export interface PhilNoticeChannelOutcome {
  status: string;
  at: string | null;
}

export interface PhilNotice {
  id: string;
  sourceKind: PhilNoticeSourceKind;
  title: string;
  body: string | null;
  urgency: PhilNoticeUrgency;
  /** In-app path only (the CHECK refuses another origin). */
  linkPath: string | null;
  readAt: string | null;
  createdAt: string;
  sms: PhilNoticeChannelOutcome | null;
  email: PhilNoticeChannelOutcome | null;
}

export interface PhilNotifyPrefs {
  inboxEnabled: boolean;
  smsEnabled: boolean;
  emailEnabled: boolean;
  /** Minutes after local midnight, 0..1439. start > end wraps midnight; equal means none. */
  quietStartMinute: number;
  quietEndMinute: number;
  /** Valid IANA timezone the quiet window is evaluated in. */
  timezone: string;
  /** Maximum SMS plus email sends per local day, 0..20. */
  dailyCap: number;
}

export type PhilNotifyPrefsPatch = Partial<PhilNotifyPrefs>;

/** Exact column defaults in 20261012121554_phil_notifications.sql. */
export const PHIL_NOTIFY_PREFS_DEFAULTS: PhilNotifyPrefs = {
  inboxEnabled: true,
  smsEnabled: false,
  emailEnabled: false,
  quietStartMinute: 1320,
  quietEndMinute: 480,
  timezone: 'America/Los_Angeles',
  dailyCap: 3,
};

/** Matches _internal.phil_is_iana_timezone: Area/Location (up to 3 segments) or UTC. */
const IANA_TIMEZONE_SHAPE = /^(UTC|[A-Z][A-Za-z_]*(\/[A-Za-z0-9_+-]+){1,2})$/;

/**
 * Validates that `timezone` satisfies both the Postgres IANA shape check
 * (rejecting abbreviations like PST and POSIX zones like EST5EDT) and the
 * runtime tz database via `Intl.DateTimeFormat` (rejecting unknown zones).
 */
export function isValidIanaTimezone(timezone: string): boolean {
  if (
    typeof timezone !== 'string' ||
    timezone.length === 0 ||
    timezone.length > 64 ||
    !IANA_TIMEZONE_SHAPE.test(timezone)
  ) {
    return false;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/** Returns a plain validation error when a patch violates a DB CHECK constraint, or null. */
export function validateNotifyPrefsPatch(patch: PhilNotifyPrefsPatch): string | null {
  for (const key of ['inboxEnabled', 'smsEnabled', 'emailEnabled'] as const) {
    if (patch[key] !== undefined && typeof patch[key] !== 'boolean') {
      return `${key} must be true or false.`;
    }
  }
  for (const [label, value] of [
    ['Quiet hours start', patch.quietStartMinute],
    ['Quiet hours end', patch.quietEndMinute],
  ] as const) {
    if (value !== undefined && (!Number.isInteger(value) || value < 0 || value > 1439)) {
      return `${label} must be between 00:00 and 23:59.`;
    }
  }
  if (
    patch.dailyCap !== undefined &&
    (!Number.isInteger(patch.dailyCap) || patch.dailyCap < 0 || patch.dailyCap > 20)
  ) {
    return 'The daily delivery cap must be a whole number from 0 to 20.';
  }
  if (patch.timezone !== undefined && !isValidIanaTimezone(patch.timezone)) {
    return 'Choose a valid IANA timezone such as America/Los_Angeles or UTC.';
  }
  return null;
}

/** The inbox shows the newest notices; older ones stay in the table. */
const PHIL_INBOX_PAGE = 50;

type NoticeRow = {
  id: string;
  source_kind: string | null;
  title: string | null;
  body: string | null;
  urgency: string | null;
  link_path: string | null;
  delivery: unknown;
  read_at: string | null;
  created_at: string;
};

type PrefsRow = {
  id?: string;
  inbox_enabled?: boolean | null;
  sms_enabled?: boolean | null;
  email_enabled?: boolean | null;
  quiet_start_minute?: number | null;
  quiet_end_minute?: number | null;
  timezone?: string | null;
  daily_cap?: number | null;
};

const URGENCIES: PhilNoticeUrgency[] = ['info', 'action', 'urgent'];
const SOURCE_KINDS: PhilNoticeSourceKind[] = ['task_run', 'work_item', 'system'];

function oneOf<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  return typeof value === 'string' && (allowed as string[]).includes(value)
    ? (value as T)
    : fallback;
}

function channel(delivery: unknown, key: 'sms' | 'email'): PhilNoticeChannelOutcome | null {
  if (!delivery || typeof delivery !== 'object') return null;
  const entry = (delivery as Record<string, unknown>)[key];
  if (!entry || typeof entry !== 'object') return null;
  const status = (entry as Record<string, unknown>).status;
  const at = (entry as Record<string, unknown>).at;
  if (typeof status !== 'string' || status.length === 0) return null;
  return { status, at: typeof at === 'string' ? at : null };
}

function noticeFromRow(row: NoticeRow): PhilNotice {
  return {
    id: row.id,
    sourceKind: oneOf(row.source_kind, SOURCE_KINDS, 'system'),
    title: row.title?.trim() || 'Phil has an update',
    body: row.body?.trim() || null,
    urgency: oneOf(row.urgency, URGENCIES, 'info'),
    linkPath: row.link_path,
    readAt: row.read_at,
    createdAt: row.created_at,
    sms: channel(row.delivery, 'sms'),
    email: channel(row.delivery, 'email'),
  };
}

function prefsFromRow(row: PrefsRow | null | undefined): PhilNotifyPrefs {
  const d = PHIL_NOTIFY_PREFS_DEFAULTS;
  if (!row) return { ...d };
  const tz =
    typeof row.timezone === 'string' && isValidIanaTimezone(row.timezone)
      ? row.timezone
      : d.timezone;
  return {
    inboxEnabled: typeof row.inbox_enabled === 'boolean' ? row.inbox_enabled : d.inboxEnabled,
    smsEnabled: typeof row.sms_enabled === 'boolean' ? row.sms_enabled : d.smsEnabled,
    emailEnabled: typeof row.email_enabled === 'boolean' ? row.email_enabled : d.emailEnabled,
    quietStartMinute:
      typeof row.quiet_start_minute === 'number' && Number.isFinite(row.quiet_start_minute)
        ? row.quiet_start_minute
        : d.quietStartMinute,
    quietEndMinute:
      typeof row.quiet_end_minute === 'number' && Number.isFinite(row.quiet_end_minute)
        ? row.quiet_end_minute
        : d.quietEndMinute,
    timezone: tz,
    dailyCap:
      typeof row.daily_cap === 'number' && Number.isFinite(row.daily_cap)
        ? row.daily_cap
        : d.dailyCap,
  };
}

function buildPrefsUpsertPayload(
  nonprofitId: string,
  patch: PhilNotifyPrefsPatch,
): Record<string, unknown> {
  const payload: Record<string, unknown> = { nonprofit_id: nonprofitId };
  if (patch.inboxEnabled !== undefined) payload.inbox_enabled = patch.inboxEnabled;
  if (patch.smsEnabled !== undefined) payload.sms_enabled = patch.smsEnabled;
  if (patch.emailEnabled !== undefined) payload.email_enabled = patch.emailEnabled;
  if (patch.quietStartMinute !== undefined) payload.quiet_start_minute = patch.quietStartMinute;
  if (patch.quietEndMinute !== undefined) payload.quiet_end_minute = patch.quietEndMinute;
  if (patch.timezone !== undefined) payload.timezone = patch.timezone;
  if (patch.dailyCap !== undefined) payload.daily_cap = patch.dailyCap;
  return payload;
}

const asError = (value: unknown): Error =>
  value instanceof Error ? value : new Error(String(value ?? 'Unknown error'));

async function savePrefs(
  nonprofitId: string,
  patch: PhilNotifyPrefsPatch,
): Promise<{ data: PhilNotifyPrefs | null; error: Error | null }> {
  const cleanOrgId = nonprofitId.trim();
  if (!cleanOrgId) {
    return { data: null, error: new Error('A nonprofit id is required.') };
  }
  const problem = validateNotifyPrefsPatch(patch);
  if (problem) {
    return { data: null, error: new Error(problem) };
  }
  const payload = buildPrefsUpsertPayload(cleanOrgId, patch);
  const r = await api.upsert('phil_notify_prefs', payload, {
    onConflict: 'nonprofit_id,user_id',
  });
  if (r.error) return { data: null, error: asError(r.error) };
  return {
    data: prefsFromRow((r.data as PrefsRow | null) ?? null),
    error: null,
  };
}

export const philNotificationsApi = {
  /** The signed-in person's newest notices in this org, newest first. */
  list: async (nonprofitId: string): Promise<{ data: PhilNotice[]; error: Error | null }> => {
    const r = await api.query('phil_notifications', (q) =>
      q
        .select('id, source_kind, title, body, urgency, link_path, delivery, read_at, created_at')
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(PHIL_INBOX_PAGE),
    );
    if (r.error) return { data: [], error: asError(r.error) };
    const rows = (r.data ?? []) as NoticeRow[];
    return { data: rows.map(noticeFromRow), error: null };
  },

  /** Mark one notice read (`read`) or unread again. Only `read_at` is granted. */
  setRead: async (id: string, read: boolean): Promise<{ error: Error | null }> => {
    const r = await api.update('phil_notifications', id, {
      read_at: read ? new Date().toISOString() : null,
    });
    return { error: r.error ? asError(r.error) : null };
  },

  /** Mark every unread notice in this org read. RLS limits it to the caller's own rows. */
  markAllRead: async (nonprofitId: string): Promise<{ error: Error | null }> => {
    const r = await api.updateWhere(
      'phil_notifications',
      { nonprofit_id: nonprofitId, read_at: { is: null } },
      { read_at: new Date().toISOString() },
    );
    return { error: r.error ? asError(r.error) : null };
  },

  /** The signed-in person's delivery preferences in this org; a missing row returns defaults. */
  getPrefs: async (
    nonprofitId: string,
  ): Promise<{ data: PhilNotifyPrefs | null; error: Error | null }> => {
    const cleanOrgId = nonprofitId.trim();
    if (!cleanOrgId) {
      return { data: null, error: new Error('A nonprofit id is required.') };
    }
    const r = await api.query('phil_notify_prefs', (q) =>
      q
        .select(
          'id, inbox_enabled, sms_enabled, email_enabled, quiet_start_minute, quiet_end_minute, timezone, daily_cap',
        )
        .eq('nonprofit_id', cleanOrgId)
        .limit(1),
    );
    if (r.error) return { data: null, error: asError(r.error) };
    const row = ((r.data ?? []) as PrefsRow[])[0] ?? null;
    return { data: prefsFromRow(row), error: null };
  },

  /** Upsert the signed-in person's delivery preferences for this org on (nonprofit_id, user_id). */
  savePrefs,
  upsertPrefs: savePrefs,
};
