import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The browser may read its own notices, set `read_at`, and read or upsert its
 * own `phil_notify_prefs` row on `(nonprofit_id, user_id)` with granted columns
 * only. These tests pin both contracts.
 */

type Builder = {
  select: (cols: string) => Builder;
  eq: (col: string, value: string) => Builder;
  order: (col: string, opts: { ascending: boolean }) => Builder;
  limit: (n: number) => Builder;
};

const calls: {
  query: Array<{ table: string; select: string; eq: Array<[string, string]> }>;
  update: Array<{ table: string; id: string; payload: Record<string, unknown> }>;
  updateWhere: Array<{ table: string; filters: unknown; payload: Record<string, unknown> }>;
  upsert: Array<{
    table: string;
    payload: Record<string, unknown>;
    options: Record<string, unknown>;
  }>;
} = { query: [], update: [], updateWhere: [], upsert: [] };

let queryResult: { data: unknown[]; error: unknown } = { data: [], error: null };
let upsertResult: { data: unknown; error: unknown } = { data: null, error: null };

vi.mock('@api/client', () => ({
  default: {
    query: async (table: string, build: (q: Builder) => Builder) => {
      const entry = { table, select: '', eq: [] as Array<[string, string]> };
      const builder: Builder = {
        select: (cols) => {
          entry.select = cols;
          return builder;
        },
        eq: (col, value) => {
          entry.eq.push([col, value]);
          return builder;
        },
        order: () => builder,
        limit: () => builder,
      };
      build(builder);
      calls.query.push(entry);
      return queryResult;
    },
    update: async (table: string, id: string, payload: Record<string, unknown>) => {
      calls.update.push({ table, id, payload });
      return { data: { id }, error: null };
    },
    updateWhere: async (table: string, filters: unknown, payload: Record<string, unknown>) => {
      calls.updateWhere.push({ table, filters, payload });
      return { error: null };
    },
    upsert: async (
      table: string,
      payload: Record<string, unknown>,
      options: Record<string, unknown> = {},
    ) => {
      calls.upsert.push({ table, payload, options });
      return upsertResult;
    },
  },
}));

import {
  PHIL_NOTIFY_PREFS_DEFAULTS,
  isValidIanaTimezone,
  philNotificationsApi,
} from './philNotifications';

const row = (over: Record<string, unknown> = {}) => ({
  id: 'n1',
  source_kind: 'task_run',
  title: 'Gifts matched',
  body: null,
  urgency: 'info',
  link_path: '/dashboard',
  delivery: {},
  read_at: null,
  created_at: '2026-10-19T12:00:00Z',
  ...over,
});

beforeEach(() => {
  calls.query = [];
  calls.update = [];
  calls.updateWhere = [];
  calls.upsert = [];
  queryResult = { data: [], error: null };
  upsertResult = { data: null, error: null };
});

describe('philNotificationsApi.list', () => {
  it('reads this org only and maps rows, including what was delivered', async () => {
    queryResult = {
      data: [
        row({
          title: '  Gifts matched  ',
          body: '',
          urgency: 'action',
          delivery: { sms: { status: 'sent', at: '2026-10-19T12:01:00Z' }, email: 'junk' },
        }),
      ],
      error: null,
    };
    const result = await philNotificationsApi.list('org-1');
    expect(calls.query[0].table).toBe('phil_notifications');
    expect(calls.query[0].eq).toEqual([['nonprofit_id', 'org-1']]);
    expect(result.error).toBeNull();
    expect(result.data[0]).toMatchObject({
      id: 'n1',
      title: 'Gifts matched',
      body: null,
      urgency: 'action',
      sms: { status: 'sent', at: '2026-10-19T12:01:00Z' },
      email: null,
    });
  });

  it('falls back to safe values for anything outside the vocabulary', async () => {
    queryResult = {
      data: [row({ source_kind: 'x', title: null, urgency: 'y', delivery: null })],
      error: null,
    };
    const { data } = await philNotificationsApi.list('org-1');
    expect(data[0]).toMatchObject({
      sourceKind: 'system',
      urgency: 'info',
      title: 'Phil has an update',
    });
  });

  it('returns the error rather than an empty inbox that looks real', async () => {
    queryResult = { data: [], error: new Error('denied') };
    const result = await philNotificationsApi.list('org-1');
    expect(result.error?.message).toBe('denied');
  });
});

describe('read state writes', () => {
  it('setRead sends read_at and nothing else', async () => {
    await philNotificationsApi.setRead('n1', true);
    await philNotificationsApi.setRead('n1', false);
    expect(calls.update.map((c) => Object.keys(c.payload))).toEqual([['read_at'], ['read_at']]);
    expect(typeof calls.update[0].payload.read_at).toBe('string');
    expect(calls.update[1].payload.read_at).toBeNull();
  });

  it('markAllRead touches only this org and only unread rows', async () => {
    await philNotificationsApi.markAllRead('org-1');
    expect(calls.updateWhere[0]).toMatchObject({
      table: 'phil_notifications',
      filters: { nonprofit_id: 'org-1', read_at: { is: null } },
    });
    expect(Object.keys(calls.updateWhere[0].payload)).toEqual(['read_at']);
  });
});

describe('philNotificationsApi.getPrefs and savePrefs', () => {
  it('returns the migration defaults when no phil_notify_prefs row exists yet', async () => {
    queryResult = { data: [], error: null };
    const result = await philNotificationsApi.getPrefs('org-1');
    expect(calls.query[0]).toMatchObject({
      table: 'phil_notify_prefs',
      eq: [['nonprofit_id', 'org-1']],
    });
    expect(result.error).toBeNull();
    expect(result.data).toEqual(PHIL_NOTIFY_PREFS_DEFAULTS);
  });

  it('maps stored preference columns and surfaces read errors without masking them', async () => {
    queryResult = {
      data: [
        {
          id: 'pref-1',
          inbox_enabled: true,
          sms_enabled: true,
          email_enabled: false,
          quiet_start_minute: 1260,
          quiet_end_minute: 420,
          timezone: 'America/New_York',
          daily_cap: 7,
        },
      ],
      error: null,
    };
    const ok = await philNotificationsApi.getPrefs('org-1');
    expect(ok.error).toBeNull();
    expect(ok.data).toEqual({
      inboxEnabled: true,
      smsEnabled: true,
      emailEnabled: false,
      quietStartMinute: 1260,
      quietEndMinute: 420,
      timezone: 'America/New_York',
      dailyCap: 7,
    });

    queryResult = { data: [], error: new Error('rls denied') };
    const failed = await philNotificationsApi.getPrefs('org-1');
    expect(failed.data).toBeNull();
    expect(failed.error?.message).toBe('rls denied');
  });

  it('upserts on (nonprofit_id,user_id) with granted columns only', async () => {
    upsertResult = {
      data: {
        id: 'pref-1',
        inbox_enabled: true,
        sms_enabled: true,
        email_enabled: true,
        quiet_start_minute: 1320,
        quiet_end_minute: 480,
        timezone: 'America/Argentina/Buenos_Aires',
        daily_cap: 5,
      },
      error: null,
    };

    const res = await philNotificationsApi.savePrefs('org-1', {
      smsEnabled: true,
      emailEnabled: true,
      timezone: 'America/Argentina/Buenos_Aires',
      dailyCap: 5,
    });

    expect(res.error).toBeNull();
    expect(res.data?.dailyCap).toBe(5);
    expect(calls.upsert).toHaveLength(1);
    expect(calls.upsert[0]).toEqual({
      table: 'phil_notify_prefs',
      payload: {
        nonprofit_id: 'org-1',
        sms_enabled: true,
        email_enabled: true,
        timezone: 'America/Argentina/Buenos_Aires',
        daily_cap: 5,
      },
      options: { onConflict: 'nonprofit_id,user_id' },
    });
    expect(philNotificationsApi.upsertPrefs).toBe(philNotificationsApi.savePrefs);
  });

  it('validates IANA timezones, quiet minutes (0..1439), and daily cap (0..20) before writing', async () => {
    expect(isValidIanaTimezone('UTC')).toBe(true);
    expect(isValidIanaTimezone('America/Los_Angeles')).toBe(true);
    expect(isValidIanaTimezone('America/Argentina/Buenos_Aires')).toBe(true);
    expect(isValidIanaTimezone('PST')).toBe(false);
    expect(isValidIanaTimezone('EST5EDT')).toBe(false);
    expect(isValidIanaTimezone('Mars/Phobos')).toBe(false);

    const badZone = await philNotificationsApi.savePrefs('org-1', { timezone: 'PST' });
    expect(badZone.error?.message).toMatch(/IANA timezone/i);

    const badWindow = await philNotificationsApi.savePrefs('org-1', { quietStartMinute: 1440 });
    expect(badWindow.error?.message).toMatch(/Quiet hours start/i);

    const badCap = await philNotificationsApi.savePrefs('org-1', { dailyCap: 21 });
    expect(badCap.error?.message).toMatch(/0 to 20/);

    expect(calls.upsert).toHaveLength(0);
  });
});
