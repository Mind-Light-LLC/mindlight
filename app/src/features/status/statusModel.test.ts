import { describe, expect, it } from 'vitest';
import type { StatusCheck, StatusUptimeDay } from '@api/domains/statusPublic';
import { formatUptime, overallStatus, uptimeSeries, windowUptime } from './statusModel';

function check(slug: string, status: StatusCheck['status']): StatusCheck {
  return { slug, status, latencyMs: 10, note: '' };
}

// Pinned clock: the window is built from this instant, never from today, so
// a test can no longer straddle midnight UTC between fixture and series.
const NOW = new Date('2026-06-15T12:00:00.000Z');

function isoDaysAgo(offset: number): string {
  const date = new Date(NOW);
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

describe('overallStatus', () => {
  it('reports the worst component, not an average', () => {
    const checks = [
      check('web', 'operational'),
      check('api', 'operational'),
      check('database', 'outage'),
      check('auth', 'operational'),
    ];
    // The failure this guards: four healthy components must not let a fifth
    // broken one render as "all systems operational".
    expect(overallStatus(checks)).toBe('outage');
  });

  it('ranks unknown as worse than operational but better than degraded', () => {
    expect(overallStatus([check('a', 'operational'), check('b', 'unknown')])).toBe('unknown');
    expect(overallStatus([check('a', 'unknown'), check('b', 'degraded')])).toBe('degraded');
  });

  it('is unknown when nothing was checked', () => {
    expect(overallStatus([])).toBe('unknown');
  });
});

describe('uptimeSeries', () => {
  const rows: StatusUptimeDay[] = [
    { component_slug: 'api', day: isoDaysAgo(0), uptime_pct: 100, sample_count: 288 },
    { component_slug: 'api', day: isoDaysAgo(2), uptime_pct: 98.5, sample_count: 288 },
    { component_slug: 'database', day: isoDaysAgo(1), uptime_pct: 50, sample_count: 10 },
  ];

  it('returns one dense cell per day in the window', () => {
    expect(uptimeSeries(rows, 'api', 5, NOW)).toHaveLength(5);
  });

  it('leaves unsampled days null rather than closing the gap', () => {
    const cells = uptimeSeries(rows, 'api', 3, NOW);
    // Ordered oldest to newest: [2 days ago, yesterday, today].
    expect(cells[0].uptimePct).toBe(98.5);
    expect(cells[1].uptimePct).toBeNull();
    expect(cells[2].uptimePct).toBe(100);
  });

  it('ignores other components', () => {
    const cells = uptimeSeries(rows, 'api', 3, NOW);
    expect(cells.some((cell) => cell.uptimePct === 50)).toBe(false);
  });
});

describe('windowUptime', () => {
  it('averages only measured days, so a sampler gap cannot inflate the number', () => {
    const cells = uptimeSeries(
      [
        { component_slug: 'api', day: isoDaysAgo(0), uptime_pct: 100, sample_count: 288 },
        { component_slug: 'api', day: isoDaysAgo(1), uptime_pct: 90, sample_count: 288 },
      ],
      'api',
      10,
      NOW,
    );
    // Eight of the ten days are unmeasured. The answer is the mean of the two
    // measured days, not 19% (treating gaps as zero) and not 100%.
    expect(windowUptime(cells)).toBe(95);
  });

  it('returns null when no day was measured', () => {
    expect(windowUptime(uptimeSeries([], 'api', 7, NOW))).toBeNull();
  });
});

describe('formatUptime', () => {
  it('says so when there is not enough data instead of printing a number', () => {
    expect(formatUptime(null)).toBe('Not enough data');
    expect(formatUptime(99.5)).toBe('99.50%');
  });
});
