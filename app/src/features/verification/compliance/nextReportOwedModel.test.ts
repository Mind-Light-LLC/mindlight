import { describe, expect, it } from 'vitest';
import { summarize, type Obligation } from '@mindlight/compliance';
import { readOf } from '../grid/data/compliancePageData';
import { fixtureFact } from '../grid/data/compliancePageFixture';
import {
  buildNextReportOwedModel,
  isAwardedGrantStatus,
  normalizeIsoDay,
  type AwardReportObligationsSlice,
} from './nextReportOwedModel';

const AS_OF = new Date('2026-11-01T05:30:00Z');
const NY = 'America/New_York';
const LA = 'America/Los_Angeles';
const READY = readOf(false, null);

function filingObligation(overrides: Partial<Obligation> = {}): Obligation {
  return {
    id: 'filing.annual-return',
    domain: 'filing',
    title: 'Annual return to the IRS',
    status: 'unknown',
    severity: null,
    finding:
      'Form 990 for the year ended December 31, 2025 is due May 15, 2027. We hold no record of whether it was filed.',
    authority: {
      citation: 'IRC 6033(a)',
      requirement: 'Annual information return due 15th day of 5th month.',
      url: null,
    },
    evidence: [],
    remedy: null,
    dueAt: '2027-05-15',
    ...overrides,
  };
}

function emptyAwardSlice(
  overrides: Partial<AwardReportObligationsSlice> = {},
): AwardReportObligationsSlice {
  return {
    read: READY,
    applications: [],
    applicationMilestones: [],
    grantMilestones: [],
    grantRecords: [],
    ...overrides,
  };
}

describe('nextReportOwedModel', () => {
  it('normalizes valid calendar ISO dates and rejects cadence prose or impossible dates', () => {
    expect(normalizeIsoDay('2026-12-08')).toBe('2026-12-08');
    expect(normalizeIsoDay('2026-12-08T14:30:00Z')).toBe('2026-12-08');
    expect(normalizeIsoDay('2026-02-30')).toBeNull();
    expect(normalizeIsoDay('Quarterly within 30 days')).toBeNull();
    expect(normalizeIsoDay(null)).toBeNull();
    expect(isAwardedGrantStatus('Awarded')).toBe(true);
    expect(isAwardedGrantStatus('drafting')).toBe(false);
  });

  it('distinguishes loading, error, partial error, and confirmed empty states cleanly', () => {
    expect(
      buildNextReportOwedModel(
        {
          nonprofit: { id: 'org-1', state: 'NY', timezone: NY },
          posture: null,
          orgFacts: [],
          obligationsRead: readOf(true, null),
        },
        AS_OF,
      ),
    ).toEqual({ state: 'loading' });

    expect(
      buildNextReportOwedModel(
        {
          nonprofit: { id: 'org-1', state: 'NY', timezone: NY },
          posture: summarize([], AS_OF),
          orgFacts: [],
          obligationsRead: READY,
          awardReports: emptyAwardSlice({ read: readOf(true, null) }),
        },
        AS_OF,
      ),
    ).toEqual({ state: 'loading' });

    expect(
      buildNextReportOwedModel(
        {
          nonprofit: { id: 'org-1', state: 'NY', timezone: NY },
          posture: null,
          orgFacts: [],
          obligationsRead: readOf(false, 'Posture engine offline'),
        },
        AS_OF,
      ),
    ).toEqual({ state: 'error', message: 'Posture engine offline' });

    // Failed award read with zero statutory obligations surfaces error instead of empty (DR-006)
    expect(
      buildNextReportOwedModel(
        {
          nonprofit: { id: 'org-1', state: 'NY', timezone: NY },
          posture: summarize([], AS_OF),
          orgFacts: [],
          obligationsRead: READY,
          awardReports: emptyAwardSlice({ read: readOf(false, 'Milestones query failed') }),
        },
        AS_OF,
      ),
    ).toEqual({ state: 'error', message: 'Milestones query failed' });

    // Confirmed empty when non-CA org has no filing obligation and zero awards
    expect(
      buildNextReportOwedModel(
        {
          nonprofit: { id: 'org-1', state: 'NY', jurisdiction_code: 'US', timezone: NY },
          posture: summarize([], AS_OF),
          orgFacts: [],
          obligationsRead: READY,
          awardReports: emptyAwardSlice(),
        },
        AS_OF,
      ),
    ).toEqual({
      state: 'empty',
      message: 'No upcoming funder reports or statutory filings owed on record.',
      completedCount: 0,
      partialError: null,
    });
  });

  it('merges grant award report milestones with IRS Form 990 and CA RRF-1, ranking deterministically with record citations', () => {
    const caFact = fixtureFact('governance.ca_rrf1_standing', 'Renewal due (2026-11-15)', {
      id: 'fact-rrf1',
      value_structured: { status: 'Renewal due', renewalDate: '2026-11-15' },
    });
    const res = buildNextReportOwedModel(
      {
        nonprofit: {
          id: 'org-ca',
          name: 'Harbor Civic Arts',
          state: 'CA',
          jurisdiction_code: 'US',
          timezone: LA,
        },
        posture: summarize([filingObligation({ dueAt: '2027-05-15' })], AS_OF),
        orgFacts: [caFact],
        obligationsRead: READY,
        awardReports: emptyAwardSlice({
          applications: [
            {
              id: 'app-overdue',
              status: 'awarded',
              grant_opportunity: { funder_name: 'Bay Community Fund', title: 'Youth Arts Grant' },
            },
            {
              id: 'app-tie',
              status: 'awarded',
              grant_opportunity: { funder_name: 'Sierra Trust', title: 'Civic Fellowship' },
            },
            {
              id: 'app-unscheduled',
              status: 'awarded',
              grant_opportunity: { funder_name: 'Marin Foundation', title: 'General Operating' },
            },
            {
              id: 'app-draft',
              status: 'drafting',
              grant_opportunity: { funder_name: 'Ignored Draft', title: 'Draft Only' },
            },
          ],
          grantMilestones: [
            {
              id: 'ms-overdue',
              application_id: 'app-overdue',
              title: 'Interim narrative report',
              kind: 'report',
              due_date: '2026-10-27',
              status: 'open',
            },
            {
              id: 'ms-done',
              application_id: 'app-overdue',
              title: 'Kickoff report',
              kind: 'report',
              due_date: '2026-06-01',
              status: 'done',
            },
          ],
          applicationMilestones: [
            {
              id: 'ams-tie',
              application_id: 'app-tie',
              title: 'Mid-year financial report',
              due_date: '2026-11-15',
              status: 'in_progress',
            },
          ],
          grantRecords: [
            {
              id: 'grant-legacy',
              status: 'awarded',
              funder_name: 'East Bay Endowment',
              grant_name: 'Neighborhood Resilience',
              reporting_requirements: [{ report: 'Final outcome report', due_date: '2026-12-01' }],
            },
          ],
        }),
      },
      AS_OF,
    );

    expect(res.state).toBe('ready');
    if (res.state !== 'ready') return;

    // #1 Next Report Owed is the overdue Bay Community Fund interim report.
    // Org-local day is 2026-10-31 in America/Los_Angeles, so Oct 27 is 4 days overdue.
    expect(res.nextReport).toMatchObject({
      id: 'grant-ms:ms-overdue',
      kind: 'grant_report',
      funderOrAuthority: 'Bay Community Fund',
      grantOrFilingTitle: 'Youth Arts Grant',
      reportType: 'Interim narrative report',
      dueDate: '2026-10-27',
      daysRemaining: -4,
      urgency: 'overdue',
      statusLabel: 'Overdue by 4 days',
      citation: {
        table: 'grant_milestones',
        recordId: 'ms-overdue',
        marker: '[record:grant_milestones/ms-overdue]',
        philMarker: '[grant_application:app-overdue]',
      },
    });

    // Verify full active ranking against the Los Angeles local day 2026-10-31:
    // 1. ms-overdue (2026-10-27, -4d)
    // 2. ams-tie (2026-11-15, +15d, grant_report wins tie over statutory_filing)
    // 3. statutory:ca-rrf1 (2026-11-15, +15d, statutory_filing)
    // 4. grant-req:grant-legacy:0 (2026-12-01, +31d, upcoming: past the 30-day window)
    // 5. statutory:irs-990 (2027-05-15, +196d)
    // 6. award-app:app-unscheduled (null due date, unscheduled)
    expect(res.activeItems.map((i) => [i.id, i.daysRemaining, i.urgency])).toEqual([
      ['grant-ms:ms-overdue', -4, 'overdue'],
      ['app-ms:ams-tie', 15, 'due_soon'],
      ['statutory:ca-rrf1', 15, 'due_soon'],
      ['grant-req:grant-legacy:0', 31, 'upcoming'],
      ['statutory:irs-990', 196, 'upcoming'],
      ['award-app:app-unscheduled', null, 'unscheduled'],
    ]);
    expect(res.overdueCount).toBe(1);
    expect(res.dueSoonCount).toBe(2);
    expect(res.datedCount).toBe(5);
    expect(res.unscheduledCount).toBe(1);
    expect(res.completedCount).toBe(1);
  });

  it('preserves statutory deadlines while reporting partialError when award report read fails', () => {
    const res = buildNextReportOwedModel(
      {
        nonprofit: { id: 'org-ca', state: 'US-CA', jurisdiction_code: 'US', timezone: LA },
        posture: summarize([filingObligation({ dueAt: '2026-11-15', status: 'at_risk' })], AS_OF),
        orgFacts: [],
        obligationsRead: READY,
        awardReports: emptyAwardSlice({ read: readOf(false, 'RLS timeout on milestones') }),
      },
      AS_OF,
    );

    expect(res.state).toBe('ready');
    if (res.state !== 'ready') return;
    expect(res.partialError).toBe('RLS timeout on milestones');
    expect(res.nextReport.id).toBe('statutory:irs-990');
    expect(res.nextReport.citation.marker).toBe('[record:nonprofits/org-ca]');
  });

  it('ranks one deadline on the Los Angeles calendar and the New York calendar', () => {
    const awardReports = emptyAwardSlice({
      applications: [
        {
          id: 'app-tz',
          status: 'awarded',
          grant_opportunity: { funder_name: 'Civic Fund', title: 'Operating Support' },
        },
      ],
      grantMilestones: [
        {
          id: 'ms-tz',
          application_id: 'app-tz',
          title: 'Quarterly report',
          kind: 'report',
          due_date: '2026-12-01',
          status: 'open',
        },
      ],
    });
    const ranked = (timezone: string, state: string) =>
      buildNextReportOwedModel(
        {
          nonprofit: { id: 'org-tz', state, jurisdiction_code: 'US', timezone },
          posture: summarize([], AS_OF),
          orgFacts: [],
          obligationsRead: READY,
          awardReports,
        },
        AS_OF,
      );

    const losAngeles = ranked(LA, 'CA');
    const newYork = ranked(NY, 'NY');
    expect(losAngeles.state).toBe('ready');
    expect(newYork.state).toBe('ready');
    if (losAngeles.state !== 'ready' || newYork.state !== 'ready') return;

    // 2026-11-01T05:30:00Z is 2026-10-31 in Los Angeles and 2026-11-01 in New York.
    // Dec 1 is 31 days out on the Pacific calendar and 30 days out in New York.
    expect(losAngeles.nextReport).toMatchObject({
      dueDate: '2026-12-01',
      daysRemaining: 31,
      urgency: 'upcoming',
      statusLabel: 'Due in 31 days',
    });
    expect(newYork.nextReport).toMatchObject({
      dueDate: '2026-12-01',
      daysRemaining: 30,
      urgency: 'due_soon',
      statusLabel: 'Due in 30 days',
    });
  });
});
