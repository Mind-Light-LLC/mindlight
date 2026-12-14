import { describe, expect, it } from 'vitest';
import {
  SHARED_SAMPLE_STENCILS,
  attachSampleStencilPayloads,
  sAct,
  sCal,
  sChart,
  sChk,
  sFeed,
  sFig,
  sGoal,
  sPipe,
  sRost,
  sSetup,
} from './testOrgSampleStencilBuilders';
import { GOVERNANCE_SAMPLE_METRICS } from './testOrgSampleMetricsGovernance';

describe('testOrgSampleStencilBuilders', () => {
  it('constructs valid stencil payloads for all 10 kinds and attaches them cleanly', () => {
    const built = [
      sFig('0 PII', 'RLS', 'Isolated'),
      sAct(1, 'item', [{ id: 'a1', title: 'Review' }], 'None'),
      sFeed(
        [{ id: 'f1', title: 'Event', at: '2026-12-10T10:00:00Z', when: 'Dec 10' }],
        '7d',
        'None',
      ),
      sPipe([{ id: 'p1', label: 'Open', count: 1 }], 'Pipeline', 'None'),
      sCal([{ id: 'c1', title: 'Walkthrough', date: '2026-12-10', when: 'Thu' }], 'None'),
      sChk(1, 1, [{ id: 'k1', title: 'Filed', state: 'done' }], 'None'),
      sRost(
        1,
        'org',
        [{ id: 'r1', title: 'Partner', kind: 'organization', status: { label: 'OK', tone: 'ok' } }],
        [{ label: 'OK', tone: 'ok', count: 1 }],
        'None',
      ),
      sGoal('5.4%', 'payout', '5.0% floor', 100, 'On track'),
      sSetup('Setup', 'Message', 'Start', 'genesis:describe'),
      sChart('$10K', 'pool', { variant: 'spark', points: [1, 2, 3] }, 'Trend', 'None'),
    ];
    expect(built.map((p) => p.kind)).toEqual([
      'figure',
      'actions',
      'feed',
      'pipeline',
      'calendar',
      'checklist',
      'roster',
      'goal',
      'setup',
      'chart',
    ]);
    const cal = built[4];
    expect(cal.kind === 'calendar' && cal.week.some((d) => d.count > 0)).toBe(true);

    expect(Object.keys(SHARED_SAMPLE_STENCILS).sort()).toEqual([
      'connections',
      'custom-workspaces',
      'needs-you',
      'people',
    ]);

    const attached = attachSampleStencilPayloads(GOVERNANCE_SAMPLE_METRICS, {
      'cash-position': built[0],
    });
    expect(attached['cash-position']?.stencilPayload?.kind).toBe('figure');
    expect(attached['cash-position']?.headlineValue).toBe('$412,800');
  });
});
