import { describe, it, expect } from 'vitest';
import { buildReportingRequirements } from './buildReportingRequirements';

describe('buildReportingRequirements', () => {
  it('returns nothing for an absent or empty post-award block', () => {
    expect(buildReportingRequirements(null, null)).toEqual([]);
    expect(buildReportingRequirements(undefined, undefined)).toEqual([]);
    expect(buildReportingRequirements({}, [])).toEqual([]);
  });

  it('turns each named report into its own row', () => {
    const rows = buildReportingRequirements(
      {
        reporting_deadlines: [
          { report: 'Annual Performance Report (APR)', cadence: 'annual', due_rule: null },
          { report: 'Federal Financial Report (SF-425)', cadence: 'quarterly', due_rule: null },
        ],
      },
      null,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].label).toBe('Annual Performance Report (APR)');
    expect(rows[1].label).toBe('Federal Financial Report (SF-425)');
  });

  it('keeps a relative due rule verbatim instead of turning it into a date', () => {
    const rows = buildReportingRequirements(
      {
        reporting_deadlines: [
          {
            report: 'Final Report',
            cadence: 'one_time',
            due_rule: 'No later than 120 days following expiration of a grant',
            due_date: null,
          },
        ],
      },
      null,
    );
    expect(rows[0].value).toBe(
      'one_time, due No later than 120 days following expiration of a grant',
    );
    expect(rows[0].value).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it('prefers a stated calendar date over the rule when the NOFO printed one', () => {
    const rows = buildReportingRequirements(
      {
        reporting_deadlines: [
          {
            report: 'Interim Report',
            due_rule: 'midway through the period of performance',
            due_date: '2027-03-31',
            submitted_via: 'G5',
          },
        ],
      },
      null,
    );
    expect(rows[0].value).toBe('due 2027-03-31, submitted via G5');
  });

  it('reads the eligibility parser as a second source and collapses duplicates', () => {
    const rows = buildReportingRequirements(
      { reporting_deadlines: [{ report: 'Final Report', cadence: 'one_time' }] },
      [
        // Same report the other parser saw, differently cased.
        { report: 'final report', cadence: 'one_time' },
        { report: 'Single Audit', type: 'audit', due_rule: 'annually if over $750,000' },
      ],
    );
    expect(rows.map((r) => r.label)).toEqual(['Final Report', 'Single Audit']);
  });

  it('works when only the eligibility parser saw the reporting section', () => {
    const rows = buildReportingRequirements(null, [
      { report: 'Progress Report', cadence: 'semiannual' },
    ]);
    expect(rows).toEqual([{ label: 'Progress Report', value: 'semiannual' }]);
  });

  it('lists standing obligations that carry no schedule', () => {
    const rows = buildReportingRequirements(
      {
        requirements: [
          { requirement: 'Credit NEA support in promotional material', type: 'reporting' },
          { requirement: 'Comply with General Terms and Conditions', type: 'compliance' },
        ],
      },
      null,
    );
    expect(rows).toEqual([
      { label: 'Credit NEA support in promotional material', value: 'reporting' },
      { label: 'Comply with General Terms and Conditions', value: 'compliance' },
    ]);
  });

  it('falls back to the summary strings only when nothing structured was parsed', () => {
    expect(
      buildReportingRequirements(
        { reporting_frequency: 'Quarterly', closeout_period: '90 days' },
        null,
      ),
    ).toEqual([
      { label: 'Reporting frequency', value: 'Quarterly' },
      { label: 'Closeout period', value: '90 days' },
    ]);

    // With a real schedule present, the summary strings are redundant noise.
    const rows = buildReportingRequirements(
      {
        reporting_frequency: 'Quarterly',
        reporting_deadlines: [{ report: 'Quarterly Progress Report', cadence: 'quarterly' }],
      },
      null,
    );
    expect(rows.map((r) => r.label)).toEqual(['Quarterly Progress Report']);
  });

  it('drops entries with neither a name nor a rule, and tolerates junk', () => {
    const rows = buildReportingRequirements(
      {
        reporting_deadlines: [
          { report: '   ' },
          null,
          'not an object',
          42,
          { report: 'Real Report' },
        ] as never,
      },
      null,
    );
    expect(rows).toEqual([{ label: 'Real Report', value: null }]);
  });

  it('falls back to the type when a report has no name', () => {
    const rows = buildReportingRequirements(
      { reporting_deadlines: [{ type: 'final_report', due_rule: 'at the end of the project' }] },
      null,
    );
    expect(rows[0].label).toBe('final_report');
  });
});
