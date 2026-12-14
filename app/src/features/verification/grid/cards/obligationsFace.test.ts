import { describe, expect, it } from 'vitest';
import { summarize } from '@mindlight/compliance';
import { readOf, type CompliancePageData } from '../data/compliancePageData';
import { compliancePageFixture, fixtureObligation } from '../data/compliancePageFixture';
import {
  formatUnreadableSourceName,
  obligationsChecklistModel,
  obligationsFace,
  reportStatuses,
} from './obligationsFace';

const AS_OF = new Date('2026-11-01T05:30:00Z');

function withTimezone(
  overrides: Partial<CompliancePageData> = {},
  timezone = 'America/Los_Angeles',
): CompliancePageData {
  const data = compliancePageFixture(overrides);
  if (data.nonprofit === null) return data;
  const recorded = data.nonprofit.timezone;
  const zone = typeof recorded === 'string' && recorded.trim().length > 0 ? recorded : timezone;
  return { ...data, nonprofit: { ...data.nonprofit, timezone: zone } };
}

function ready(input = withTimezone()) {
  const face = obligationsFace(input);
  if (face.state !== 'ready') throw new Error(`expected a ready face, got ${face.state}`);
  return face;
}

describe('obligationsFace', () => {
  it('waits on the engine and says when it could not check', () => {
    const base = withTimezone();
    const withRead = (read: ReturnType<typeof readOf>) => ({
      ...base,
      reads: { ...base.reads, obligations: read },
    });
    expect(obligationsFace(withRead(readOf(true, null)))).toEqual({ state: 'loading' });
    expect(obligationsFace(withRead(readOf(false, 'Network down')))).toEqual({
      state: 'failed',
      sentence: 'Could not check your obligations.',
    });
  });

  it('counts met of every obligation that binds, with each group carrying its own total', () => {
    const face = ready();
    expect(face.line).toBe('6 of 11 met');
    expect(face.figure).toEqual({ value: 6, of: 11, unit: 'met' });
    expect(face.tally).toEqual({ met: 6, comingDue: 0, notMet: 1, notChecked: 4, total: 11 });
    expect(face.groups.map(({ key, title, tabId, met, total }) => [key, title, tabId, met, total]))
      // prettier-ignore
      .toEqual([
        ['filing', 'Federal filing', 'filing', 0, 3],
        ['restricted-funds', 'Restricted funds', 'restricted-funds', 2, 2],
        ['governance', 'Governance', 'governance', 3, 4],
        ['reports', 'Reports', 'reports', 1, 2],
      ]);
  });

  it('keeps not checked as its own state, never met and never not met', () => {
    const filing = ready().groups[0];
    expect(filing).toMatchObject({ met: 0, notMet: 0, notChecked: 3, total: 3 });
    const reports = ready({ ...withTimezone(), nonprofit: null }).groups[3];
    expect(reports).toMatchObject({ met: 0, notMet: 0, notChecked: 2, total: 2 });
  });

  it('counts coming due apart from met, leaves out what does not apply, and drops no domain', () => {
    const posture = summarize(
      [
        fixtureObligation('f1', 'filing', 'at_risk'),
        fixtureObligation('f2', 'filing', 'not_applicable'),
        fixtureObligation('x1', 'financial-integrity', 'met'),
      ],
      AS_OF,
    );
    const face = ready(withTimezone({ posture, unreadableSources: ['grants'] }));
    expect(face.groups[0]).toMatchObject({ met: 0, comingDue: 1, total: 1 });
    expect(face.groups[4]).toMatchObject({ key: 'financial-integrity', tabId: null, met: 1 });
    expect(face.tally.total).toBe(4);
    expect(face.unreadableSources).toEqual(['grants']);
  });

  it('reads the annual report from the organization row, and only a safe link counts', () => {
    expect(reportStatuses({ annual_report_url: 'https://example.org/r.pdf' })).toEqual([
      'met',
      'unknown',
    ]);
    expect(reportStatuses({ annual_report_url: 'javascript:alert(1)' })[0]).toBe('unmet');
    expect(reportStatuses({})[0]).toBe('unmet');
  });

  it('surfaces ranked Next Report Owed with record provenance citation on the face model', () => {
    const base = withTimezone({
      awardReports: {
        read: readOf(false, null),
        applications: [
          {
            id: 'app-42',
            status: 'awarded',
            grant_opportunity: {
              funder_name: 'California Wellness Foundation',
              title: 'Core Support',
            },
          },
        ],
        applicationMilestones: [],
        grantMilestones: [
          {
            id: 'ms-99',
            application_id: 'app-42',
            kind: 'report',
            title: 'Annual Progress Report',
            due_date: '2026-11-20',
            status: 'open',
          },
        ],
        grantRecords: [],
      },
    });
    const face = obligationsFace(base, AS_OF);
    expect(face.state).toBe('ready');
    if (face.state !== 'ready') return;
    expect(face.nextReportOwed.state).toBe('ready');
    if (face.nextReportOwed.state !== 'ready') return;
    expect(face.nextReportOwed.nextReport).toMatchObject({
      funderOrAuthority: 'California Wellness Foundation',
      grantOrFilingTitle: 'Core Support',
      reportType: 'Annual Progress Report',
      dueDate: '2026-11-20',
      daysRemaining: 20,
      citation: {
        marker: '[record:grant_milestones/ms-99]',
        philMarker: '[grant_application:app-42]',
      },
    });
  });

  it('builds ChecklistModel across blocked, due, todo, empty, and done states and hides items at summary', () => {
    const posture = summarize(
      [
        fixtureObligation('f1', 'filing', 'unmet'),
        fixtureObligation('r1', 'restricted-funds', 'at_risk'),
        fixtureObligation('g1', 'governance', 'met'),
      ],
      AS_OF,
    );
    const input = withTimezone({
      posture,
      nonprofit: {
        annual_report_url: 'https://example.org/r.pdf',
        timezone: 'America/Los_Angeles',
      },
    });
    const full = obligationsChecklistModel(input, { visibility: 'full' }, AS_OF);
    expect(full.done).toBe(2);
    expect(full.total).toBe(5);
    expect(full.action).toEqual({ label: 'Review obligations' });
    expect(full.items).toEqual([
      {
        id: 'filing',
        title: 'Federal filing',
        detail: '0 of 1 met',
        state: 'blocked',
        status: { label: '1 not met', tone: 'danger' },
      },
      {
        id: 'restricted-funds',
        title: 'Restricted funds',
        detail: '0 of 1 met',
        state: 'due',
        status: { label: '1 coming due', tone: 'warn' },
      },
      {
        id: 'governance',
        title: 'Governance',
        detail: '1 of 1 met',
        state: 'done',
        status: { label: 'All met', tone: 'ok' },
      },
      {
        id: 'reports',
        title: 'Reports',
        detail: '1 of 2 met',
        state: 'todo',
        status: { label: '1 not checked', tone: 'quiet' },
      },
    ]);

    const emptyGroups = obligationsChecklistModel(
      withTimezone({ posture: summarize([], AS_OF) }),
      { visibility: 'full' },
      AS_OF,
    );
    expect(emptyGroups.items[0]).toEqual({
      id: 'filing',
      title: 'Federal filing',
      detail: 'None on record',
      state: 'todo',
      status: { label: 'None active', tone: 'quiet' },
    });

    const summary = obligationsChecklistModel(input, { visibility: 'summary' }, AS_OF);
    expect(summary).toEqual({
      done: 2,
      total: 5,
      items: [],
      zeroLine: 'No obligations apply on record.',
    });
  });

  it('formats unreadable source keys in plain language', () => {
    expect(formatUnreadableSourceName('irs_filings')).toBe('IRS filings');
    expect(formatUnreadableSourceName('board')).toBe('board records');
    expect(formatUnreadableSourceName('grants')).toBe('grants');
    expect(formatUnreadableSourceName('custom_source_key')).toBe('custom source key');
  });
});
