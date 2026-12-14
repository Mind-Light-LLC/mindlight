/**
 * The pure digest: windows, access, row order, quiet workspaces, caps, and the
 * card data shape T10's fixture pins. No `any`. No em dashes.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import { ACTIVITY_DIGEST_LIMITS, type DigestRaw, emptyDigestRaw } from './activityDigest.port.ts';
import {
  buildActivityDigest,
  digestModelText,
  digestReadSince,
  digestWindows,
  readableWorkspaces,
} from './activityDigest.ts';
import type { RecordAccess } from '../access/recordKinds.ts';

const NOW = new Date('2026-12-09T16:31:00.000Z');
const ME = '11111111-1111-4111-8111-111111111111';
const MARIA = '22222222-2222-4222-8222-222222222222';
const LEAD: RecordAccess = {
  allowed: ['finance', 'donors', 'volunteers'],
  denied: [],
  basis: 'leadership',
};
const VOLUNTEER: RecordAccess = {
  allowed: [],
  denied: ['finance', 'donors', 'volunteers'],
  basis: 'capabilities',
  role: 'volunteer',
};

function hoursAgo(h: number): string {
  return new Date(NOW.getTime() - h * 3_600_000).toISOString();
}

function busyRaw(): DigestRaw {
  const raw = emptyDigestRaw();
  raw.sections.rows = [
    { id: 's1', title: 'Budget', status: 'in_review', assigneeId: ME, approvedBy: null, approvedAt: null, updatedAt: hoursAgo(2) },
    { id: 's2', title: 'Need', status: 'done', assigneeId: MARIA, approvedBy: MARIA, approvedAt: hoursAgo(3), updatedAt: hoursAgo(3) },
  ]; // prettier-ignore
  raw.waitingSections.rows = [raw.sections.rows[0]];
  raw.deadlines.rows = [{ id: 'm1', title: 'Hartwell submit', dueDate: '2026-12-11', ownerId: ME }];
  raw.gifts.rows = [
    { id: 'g1', amount: 1000, currency: 'usd', createdAt: hoursAgo(30), donorName: 'Okafor Family Fund' },
    { id: 'g2', amount: 650, currency: null, createdAt: hoursAgo(50), donorName: null },
    { id: 'g3', amount: 500, currency: 'USD', createdAt: hoursAgo(24 * 20), donorName: 'Lee' },
  ]; // prettier-ignore
  raw.lapsedSeries.rows = [{ id: 'r1', at: hoursAgo(40), by: null }];
  raw.transactions.rows = [
    { id: 't1', createdAt: hoursAgo(10), category: 'rent' },
    { id: 't2', createdAt: hoursAgo(12), category: null },
  ];
  raw.services.rows = [{ id: 'v1', at: hoursAgo(5), by: MARIA }];
  raw.events.rows = [
    { id: 'e1', title: 'Fall Gala', eventDate: hoursAgo(24 * 6), closedOutAt: hoursAgo(24 * 3) },
  ];
  raw.teammates = { [MARIA]: 'Maria Chen' };
  return raw;
}

function build(raw: DigestRaw, access: RecordAccess | undefined = LEAD) {
  return buildActivityDigest(raw, {
    now: NOW,
    userId: ME,
    readable: readableWorkspaces({ recordAccess: access }),
    period: 'this_week',
  });
}

Deno.test(
  'windows: today from 00:00 UTC, last 7 and last 30 days ending now, labels follow',
  () => {
    const w = digestWindows(NOW);
    assertEquals(w.today.since.toISOString(), '2026-12-09T00:00:00.000Z');
    assertEquals(w.this_week.since.toISOString(), '2026-12-02T16:31:00.000Z');
    assertEquals(w.this_month.since.toISOString(), '2026-11-09T16:31:00.000Z');
    assertEquals(
      [w.today.label, w.this_week.label, w.this_month.label],
      ['Today', 'Last 7 days', 'Last 30 days'],
    );
    assertEquals(digestReadSince(NOW).toISOString(), w.this_month.since.toISOString());
  },
);

Deno.test('access: money workspaces need record access; absent access fails closed', () => {
  assert(readableWorkspaces({ recordAccess: LEAD }).has('donors'));
  assert(readableWorkspaces({ recordAccess: LEAD }).has('financials'));
  for (const access of [VOLUNTEER, undefined]) {
    const seen = readableWorkspaces({ recordAccess: access });
    assertEquals(seen.has('donors'), false);
    assertEquals(seen.has('financials'), false);
    assert(seen.has('grants'));
  }
  assertEquals(
    readableWorkspaces({ recordAccess: LEAD, caseReadsAllowed: false }).has('programs'),
    false,
  );
});

Deno.test('empty: every window is calm, no rows, readable workspaces listed quiet', () => {
  const data = build(emptyDigestRaw());
  for (const id of ['today', 'this_week', 'this_month'] as const) {
    assertEquals(data.periods[id].rows, []);
    assertEquals(data.periods[id].quiet, ['grants', 'donors', 'financials', 'programs', 'events']);
  }
  assert(digestModelText(data).includes('nothing changed'));
});

Deno.test('order: needs you first, then news, then done (decision #7 default)', () => {
  const week = build(busyRaw()).periods.this_week;
  const tones = week.rows.map((row) => row.badge.tone);
  assertEquals(tones, [...tones].sort((a, b) => ['needs_you', 'info', 'done'].indexOf(a) - ['needs_you', 'info', 'done'].indexOf(b))); // prettier-ignore
  assertEquals(week.rows[0].workspace, 'grants');
  assertEquals(week.rows[0].headline, '1 grant section waiting on you');
  assert(week.rows[0].detail?.includes('due **Fri, Dec 11**'));
  assertEquals(week.rows[0].by, 'you and Maria Chen');
  const donors = week.rows.find((row) => row.workspace === 'donors');
  assertEquals(donors?.headline, '2 new gifts, $1,650');
  assertEquals(donors?.badge, { label: '1 lapsed', tone: 'needs_you' });
  assert(donors?.detail?.includes('**$1,000** from Okafor Family Fund'));
  assertEquals(week.rows.at(-1)?.workspace, 'events');
  assertEquals(week.rows.at(-1)?.badge.tone, 'done');
  assertEquals(week.quiet, []);
});

Deno.test('windows bucket the one read: the 20-day-old gift shows only this month', () => {
  const data = build(busyRaw());
  const month = data.periods.this_month.rows.find((r) => r.workspace === 'donors');
  assertEquals(month?.headline, '3 new gifts, $2,150');
  const today = data.periods.today;
  assertEquals(
    today.rows.find((r) => r.workspace === 'donors'),
    undefined,
  );
  assert(today.quiet.includes('donors'));
  // What waits on the asker is current state: it shows today too.
  assertEquals(today.rows[0].badge.tone, 'needs_you');
});

Deno.test(
  'permission-filtered: a volunteer never sees money rows, even if the read over-returned',
  () => {
    const data = build(busyRaw(), VOLUNTEER);
    for (const period of Object.values(data.periods)) {
      assertEquals(period.rows.filter((r) => r.workspace === 'donors' || r.workspace === 'financials'), []); // prettier-ignore
      assertEquals(period.quiet.includes('donors') || period.quiet.includes('financials'), false);
    }
    const text = digestModelText(data);
    assertEquals(text.includes('gift'), false);
    assertEquals(text.includes('Okafor'), false);
  },
);

Deno.test('capped: rows per window and read caps are both visible, never silent', () => {
  const raw = busyRaw();
  raw.gifts.capped = true;
  const data = buildActivityDigest(raw, {
    now: NOW,
    userId: ME,
    readable: readableWorkspaces({ recordAccess: LEAD }),
    period: 'this_week',
    limits: { ...ACTIVITY_DIGEST_LIMITS, maxRowsPerPeriod: 2, modelTextChars: 200 },
  });
  const week = data.periods.this_week;
  assertEquals(week.rows.length, 2);
  // A workspace cut by the row cap still had news, so it is never called quiet.
  assertEquals(week.quiet, []);
  const month = buildActivityDigest(raw, {
    now: NOW,
    userId: ME,
    readable: readableWorkspaces({ recordAccess: LEAD }),
    period: 'this_month',
  }).periods.this_month;
  assertEquals(month.rows.find((r) => r.workspace === 'donors')?.headline, '3+ new gifts');
  assert(digestModelText(data, { ...ACTIVITY_DIGEST_LIMITS, modelTextChars: 200 }).length <= 200);
});

Deno.test('shape: card data uses only the keys T10 fixture pins', async () => {
  const url = new URL(
    '../../../../../src/features/phil/components/cards/activityDigest/__fixtures__/activityDigestCard.fixture.json',
    import.meta.url,
  );
  const fixture = JSON.parse(await Deno.readTextFile(url)) as {
    data: { periods: Record<string, { rows: Record<string, unknown>[] }> };
  };
  const fixtureRowKeys = new Set(
    Object.values(fixture.data.periods).flatMap((p) => p.rows.flatMap((r) => Object.keys(r))),
  );
  const data = build(busyRaw());
  assertEquals(Object.keys(data).sort(), ['asOf', 'period', 'periods']);
  for (const period of Object.values(data.periods)) {
    assertEquals(Object.keys(period).sort(), ['label', 'quiet', 'rows', 'since']);
    for (const row of period.rows) {
      for (const key of Object.keys(row)) assert(fixtureRowKeys.has(key), `unexpected key ${key}`);
    }
  }
});
