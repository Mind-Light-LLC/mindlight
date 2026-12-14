import { describe, expect, it } from 'vitest';
import type { PhilV3Card } from '@/types/philV3Envelope';
import fixture from './__fixtures__/activityDigestCard.fixture.json';
import {
  MAX_DIGEST_ROWS,
  MAX_QUIET_WORKSPACES,
  activityDigestCardView,
  digestWindowLabel,
  type DigestPeriodView,
} from './activityDigestCardModel';

const FIXTURE: PhilV3Card = fixture;

function digest(data: Record<string, unknown>): PhilV3Card {
  return { id: 'd', kind: 'activity_digest', title: 'What changed', data };
}

function row(workspace: string, headline: string, extra: Record<string, unknown> = {}) {
  return { workspace, headline, ...extra };
}

describe('activityDigestCardView', () => {
  it('reads the shared fixture: three windows, opening on the one the data names', () => {
    const view = activityDigestCardView(FIXTURE);
    expect(view?.initial).toBe('this_week');
    expect(view?.periods.map((period) => period.id)).toEqual(['today', 'this_week', 'this_month']);
    const week = view?.periods[1];
    expect(week?.label).toBe('Since Monday');
    expect(week?.rows.map((r) => r.workspace)).toEqual([
      'grants',
      'donors',
      'financials',
      'programs',
      'events',
    ]);
    expect(week?.rows[0]?.by).toBe('Maria Chen, this morning');
    expect(week?.rows[0]?.badge).toEqual({ label: 'Needs you', tone: 'needs_you' });
    expect(week?.rows[0]?.open?.target).toBe('grants:3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b');
    expect(week?.rows[3]?.open).toBeNull();
    expect(week?.quiet.map((q) => q.workspace)).toEqual(['team', 'discovery-map']);
    expect(week?.asOf).toBe('2026-12-09T16:31:00.000Z');
  });

  it('drops malformed rows and keeps the readable ones', () => {
    const view = activityDigestCardView(
      digest({
        periods: {
          this_week: {
            rows: [
              null,
              'text',
              { workspace: 'grants' },
              { headline: 'No workspace' },
              { workspace: '   ', headline: 'Blank workspace' },
              row('finances', 'Kept', { badge: { label: '3', tone: 'loud' }, by: 7 }),
            ],
          },
        },
      }),
    );
    const rows = view?.periods[0]?.rows ?? [];
    expect(rows).toHaveLength(1);
    expect(rows[0]?.workspace).toBe('financials');
    expect(rows[0]?.badge).toEqual({ label: '3', tone: 'info' });
    expect(rows[0]?.by).toBeNull();
  });

  it('drops a row door whose target is not in the closed catalog', () => {
    const view = activityDigestCardView(
      digest({
        periods: {
          today: {
            rows: [
              row('grants', 'Bad door', {
                open: {
                  taskActionVersion: 1,
                  stepIndex: 0,
                  intent: 'Open',
                  actionKind: 'navigate',
                  target: 'nowhere:at:all',
                  args: {},
                  risk: 'read_only',
                },
              }),
              row('grants', 'Not a navigate step', {
                open: {
                  actionKind: 'assistant_action',
                  target: 'grants',
                  risk: 'commits_on_approve',
                },
              }),
            ],
          },
        },
      }),
    );
    expect(view?.periods[0]?.rows.map((r) => r.open)).toEqual([null, null]);
  });

  it('orders what needs you first, then news, then what is done, keeping data order within each', () => {
    const view = activityDigestCardView(
      digest({
        periods: {
          this_week: {
            rows: [
              row('events', 'Done one', { badge: { label: 'Done', tone: 'done' } }),
              row('programs', 'News one'),
              row('donors', 'Urgent one', { badge: { label: '1 lapsed', tone: 'needs_you' } }),
              row('financials', 'News two', { badge: { label: '14', tone: 'info' } }),
              row('grants', 'Urgent two', { badge: { label: 'Needs you', tone: 'needs_you' } }),
            ],
          },
        },
      }),
    );
    expect(view?.periods[0]?.rows.map((r) => r.headline)).toEqual([
      'Urgent one',
      'Urgent two',
      'News one',
      'News two',
      'Done one',
    ]);
  });

  it('caps rows and quiet workspaces, and never lists a workspace as quiet when it has a row', () => {
    const many = Array.from({ length: MAX_DIGEST_ROWS + 5 }, (_, i) => row(`ws-${i}`, `Row ${i}`));
    const quiet = ['grants', 'ws-0', ...Array.from({ length: 20 }, (_, i) => `quiet-${i}`)];
    const view = activityDigestCardView(digest({ periods: { this_week: { rows: many, quiet } } }));
    const period = view?.periods[0];
    expect(period?.rows).toHaveLength(MAX_DIGEST_ROWS);
    expect(period?.quiet).toHaveLength(MAX_QUIET_WORKSPACES);
    expect(period?.quiet.map((q) => q.workspace)).not.toContain('ws-0');
    expect(period?.quiet[0]?.workspace).toBe('grants');
  });

  it('keeps an empty window as a real, calm answer', () => {
    const view = activityDigestCardView(
      digest({ periods: { today: { label: 'Today', rows: [] } } }),
    );
    expect(view?.initial).toBe('today');
    expect(view?.periods[0]?.rows).toEqual([]);
  });

  it('drops a window whose rows were all unreadable rather than calling it quiet', () => {
    const view = activityDigestCardView(
      digest({
        period: 'today',
        periods: {
          today: { rows: [{ nope: true }] },
          this_month: { rows: [row('donors', 'Gifts')] },
        },
      }),
    );
    expect(view?.periods.map((p) => p.id)).toEqual(['this_month']);
    expect(view?.initial).toBe('this_month');
  });

  it('returns null when nothing is usable, so the generic card renders', () => {
    expect(activityDigestCardView(digest({}))).toBeNull();
    expect(activityDigestCardView(digest({ periods: [] }))).toBeNull();
    expect(activityDigestCardView(digest({ periods: { yesterday: { rows: [] } } }))).toBeNull();
    expect(activityDigestCardView(digest({ periods: { this_week: { rows: 'x' } } }))).toBeNull();
    expect(activityDigestCardView({ id: 'x', kind: 'activity_digest', title: 'T' })).toBeNull();
  });

  it('falls back to this week, then the first window, when the named period is missing', () => {
    const both = activityDigestCardView(
      digest({ period: 'today', periods: { this_week: { rows: [] }, this_month: { rows: [] } } }),
    );
    expect(both?.initial).toBe('this_week');
    const monthOnly = activityDigestCardView(digest({ periods: { this_month: { rows: [] } } }));
    expect(monthOnly?.initial).toBe('this_month');
  });
});

describe('digestWindowLabel', () => {
  const base: DigestPeriodView = {
    id: 'this_week',
    label: null,
    since: null,
    asOf: null,
    rows: [],
    quiet: [],
  };

  it('uses the label the data gives', () => {
    expect(digestWindowLabel({ ...base, label: 'Since Monday' })).toBe('Since Monday');
  });

  it('formats the since stamp when there is no label, and never invents a window', () => {
    expect(digestWindowLabel({ ...base, since: '2026-12-07T20:00:00.000Z' })).toMatch(
      /^Since \w+, Dec \d+$/,
    );
    expect(digestWindowLabel({ ...base, since: 'not a date' })).toBeNull();
    expect(digestWindowLabel(base)).toBeNull();
  });
});
