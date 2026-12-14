import { describe, it, expect } from 'vitest';
import { buildWorkspaceFromExtract, type NofoExtract } from './buildWorkspaceFromExtract';

const fullExtract: NofoExtract = {
  application_tasks: {
    narrative: [
      { task: 'Statement of need', description: 'Describe the problem.', page_limit: 3 },
      { task: 'Project design', description: 'Describe the approach.' },
    ],
    financial: [
      { task: 'Project budget', description: 'Itemize costs.', source_context: 'See section IV.' },
    ],
    personnel: [{ task: 'Key staff bios', description: 'Attach resumes.' }],
    formatting: [{ task: 'Formatting', description: '12pt, 1 inch margins.' }],
  },
  timeline: {
    q_and_a_deadline: '2026-04-15',
    application_deadline: '2026-05-01',
    award_announcement: '2026-07-01',
    project_start: '2026-08-01',
  },
  post_award: { reporting_frequency: 'Quarterly' },
};

describe('buildWorkspaceFromExtract', () => {
  it('maps application tasks into ordered sections by funder group', () => {
    const { sections } = buildWorkspaceFromExtract(fullExtract);
    expect(sections).toHaveLength(5);
    expect(sections.map((s) => s.kind)).toEqual([
      'narrative',
      'narrative',
      'financial',
      'personnel',
      'formatting',
    ]);
    expect(sections.map((s) => s.order_index)).toEqual([0, 1, 2, 3, 4]);
    expect(sections[0]).toMatchObject({
      title: 'Statement of need',
      question_text: 'Describe the problem.',
      page_limit: 3,
    });
    // missing page_limit becomes null, not undefined
    expect(sections[1].page_limit).toBeNull();
    expect(sections[2].source_context).toBe('See section IV.');
  });

  it('keeps the tasks the parser filed under other, which used to be dropped', () => {
    // The extraction prompt in grant-api names FIVE categories and 'other' is
    // the fifth. TASK_GROUPS read four, so anything the model put there vanished
    // between the parse and the workspace: no section, no outline row, and no
    // trace to notice it by. It lands last, as narrative, because that is the
    // shape of a task whose shape we do not know.
    const { sections } = buildWorkspaceFromExtract({
      application_tasks: {
        narrative: [{ task: 'Statement of need', description: 'Describe the problem.' }],
        other: [
          { task: 'Certification of lobbying', description: 'Sign and return SF-LLL.' },
          { task: 'Indirect cost rate agreement', description: 'Attach your NICRA.' },
        ],
      },
    });
    expect(sections.map((s) => s.title)).toEqual([
      'Statement of need',
      'Certification of lobbying',
      'Indirect cost rate agreement',
    ]);
    expect(sections.map((s) => s.kind)).toEqual(['narrative', 'narrative', 'narrative']);
    expect(sections.map((s) => s.order_index)).toEqual([0, 1, 2]);
  });

  it('derives milestones from NOFO dates plus standard internal starters, in order', () => {
    const { milestones } = buildWorkspaceFromExtract(fullExtract);
    expect(milestones.map((m) => m.title)).toEqual([
      'Questions and answers deadline',
      'First draft complete',
      'Internal review',
      'Submit application',
      'Award announcement',
      'Project start',
      'Reporting: Quarterly',
    ]);
    expect(milestones.map((m) => m.order_index)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const submit = milestones.find((m) => m.kind === 'submit');
    expect(submit?.due_date).toBe('2026-05-01');
    expect(submit?.source).toBe('nofo');
    // date-less internal starters carry no fabricated date
    expect(milestones.find((m) => m.title === 'First draft complete')?.due_date).toBeNull();
  });

  it('is safe on an empty or null extract and still seeds a startable plan', () => {
    const { sections, milestones } = buildWorkspaceFromExtract(null);
    expect(sections).toEqual([]);
    expect(milestones.map((m) => m.title)).toEqual([
      'First draft complete',
      'Internal review',
      'Submit application',
    ]);
    const submit = milestones.find((m) => m.kind === 'submit');
    expect(submit?.due_date).toBeNull();
    expect(submit?.source).toBe('ai');
  });

  it('skips empty task rows and falls back to the LOI deadline for submit', () => {
    const { sections, milestones } = buildWorkspaceFromExtract({
      application_tasks: {
        narrative: [
          { task: '   ', description: '' },
          { task: 'Real one', description: 'x' },
        ],
      },
      timeline: { loi_deadline: '2026-03-10' },
    });
    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe('Real one');
    expect(milestones.find((m) => m.kind === 'submit')?.due_date).toBe('2026-03-10');
  });

  describe('post-award reporting', () => {
    it('seeds one report milestone per obligation the NOFO named', () => {
      const { milestones } = buildWorkspaceFromExtract({
        post_award: {
          reporting_deadlines: [
            { report: 'Annual Performance Report', cadence: 'annual', due_rule: 'each year' },
            { report: 'Final Report', cadence: 'one_time', due_rule: 'within 120 days' },
          ],
        },
      });
      const reports = milestones.filter((m) => m.kind === 'report');
      expect(reports.map((m) => m.title)).toEqual([
        'Annual Performance Report (annual)',
        'Final Report (one_time)',
      ]);
    });

    it('leaves a relative report undated and keeps its rule as the context', () => {
      const { milestones } = buildWorkspaceFromExtract({
        post_award: {
          reporting_deadlines: [
            {
              report: 'Federal Financial Report',
              cadence: 'quarterly',
              due_rule: 'no later than 30 days after each quarter ends',
              due_date: null,
            },
          ],
        },
      });
      const report = milestones.find((m) => m.kind === 'report');
      expect(report?.due_date).toBeNull();
      expect(report?.source_context).toBe('no later than 30 days after each quarter ends');
    });

    it('dates a report only when the NOFO printed a calendar date', () => {
      const { milestones } = buildWorkspaceFromExtract({
        post_award: {
          reporting_deadlines: [{ report: 'Interim Report', due_date: '2027-03-31' }],
        },
      });
      expect(milestones.find((m) => m.kind === 'report')?.due_date).toBe('2027-03-31');
    });

    it('keeps the frequency milestone only when no individual report was found', () => {
      const withFrequencyOnly = buildWorkspaceFromExtract({
        post_award: { reporting_frequency: 'Quarterly' },
      });
      expect(withFrequencyOnly.milestones.filter((m) => m.kind === 'report')).toHaveLength(1);
      expect(withFrequencyOnly.milestones.find((m) => m.kind === 'report')?.title).toBe(
        'Reporting: Quarterly',
      );

      // With real reports parsed, the bare frequency line is redundant.
      const withReports = buildWorkspaceFromExtract({
        post_award: {
          reporting_frequency: 'Quarterly',
          reporting_deadlines: [{ report: 'Quarterly Progress Report' }],
        },
      });
      expect(withReports.milestones.filter((m) => m.kind === 'report').map((m) => m.title)).toEqual(
        ['Quarterly Progress Report'],
      );
    });

    it('places reporting after the submission milestones', () => {
      const { milestones } = buildWorkspaceFromExtract({
        ...fullExtract,
        post_award: { reporting_deadlines: [{ report: 'Final Report' }] },
      });
      const submitIndex = milestones.findIndex((m) => m.kind === 'submit');
      const reportIndex = milestones.findIndex((m) => m.kind === 'report');
      expect(reportIndex).toBeGreaterThan(submitIndex);
    });
  });
});
