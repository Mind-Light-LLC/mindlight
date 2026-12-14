import { describe, it, expect } from 'vitest';
import {
  buildRequirementsFromExtract,
  type BuildRequirementsInput,
} from './buildRequirementsFromExtract';

/**
 * The mapper reshapes the parser output the intake hook already holds into
 * normalized requirement insert rows, one per kind, and never fabricates a citation
 * for an un-cited criterion. These tests cover a full extract, a partial one, and an
 * empty one.
 */

function baseInput(overrides: Partial<BuildRequirementsInput> = {}): BuildRequirementsInput {
  return {
    applicationId: 'app1',
    nonprofitId: 'org1',
    extract: null,
    eligibility: null,
    ...overrides,
  };
}

const FULL: BuildRequirementsInput = {
  applicationId: 'app1',
  nonprofitId: 'org1',
  extract: {
    timeline: {
      application_deadline: '2026-08-01',
      award_announcement: '2026-10-01',
    },
    application_tasks: {
      narrative: [{ task: 'Project narrative', description: 'Describe the program.' }],
      financial: [{ task: 'Budget', description: null }],
      personnel: [],
      formatting: [{ task: '12pt font', description: null }],
    },
  },
  eligibility: {
    eligibility_criteria: [
      {
        label: 'Must be a 501c3',
        reason: 'Federal tax status required.',
        citation: { ref_id: 'p2', snippet: 'Applicants must be tax-exempt 501(c)(3).' },
      },
      { label: 'Operate in-state', reason: 'Geographic scope.', citation: null },
    ],
    deadlines: ['Rolling questions accepted through July'],
    required_documents: ['IRS determination letter', 'Board roster'],
    budget_limits: { min: 10000, max: 50000, notes: 'Indirect capped at 10 percent.' },
    review_criteria: ['Impact', 'Feasibility'],
    model_version: 'nofo-parser-v2',
  },
};

describe('buildRequirementsFromExtract', () => {
  it('returns [] for an empty extract and eligibility', () => {
    expect(buildRequirementsFromExtract(baseInput())).toEqual([]);
  });

  it('returns [] when application or nonprofit id is missing', () => {
    expect(buildRequirementsFromExtract(baseInput({ applicationId: '' }))).toEqual([]);
    expect(buildRequirementsFromExtract(baseInput({ nonprofitId: '' }))).toEqual([]);
  });

  it('maps a deadline row from a dated timeline entry', () => {
    const rows = buildRequirementsFromExtract(FULL).filter((r) => r.kind === 'deadline');
    const appDeadline = rows.find((r) => r.label === 'Application deadline');
    expect(appDeadline?.value).toBe('2026-08-01');
    expect(appDeadline?.source).toBe('nofo-parser');
    expect(appDeadline?.model_version).toBe('nofo-parser-v2');
  });

  it('maps funding min / max / notes as separate rows', () => {
    const rows = buildRequirementsFromExtract(FULL).filter((r) => r.kind === 'funding');
    expect(rows.map((r) => r.label)).toEqual(['Minimum award', 'Maximum award', 'Funding notes']);
    expect(rows.map((r) => r.value)).toEqual(['10000', '50000', 'Indirect capped at 10 percent.']);
  });

  it('maps an eligibility criterion with a citation and one without, never fabricating', () => {
    const rows = buildRequirementsFromExtract(FULL).filter((r) => r.kind === 'eligibility');
    const cited = rows.find((r) => r.label === 'Must be a 501c3');
    const uncited = rows.find((r) => r.label === 'Operate in-state');
    expect(cited?.citation).toEqual({
      doc_id: '',
      page: 'p2',
      snippet: 'Applicants must be tax-exempt 501(c)(3).',
    });
    expect(uncited?.citation).toBeNull();
  });

  it('maps section rows from narrative and financial application tasks', () => {
    const rows = buildRequirementsFromExtract(FULL).filter((r) => r.kind === 'section');
    expect(rows.map((r) => r.label)).toEqual(['Project narrative', 'Budget']);
  });

  it('maps attachment rows from required_documents and formatting tasks', () => {
    const rows = buildRequirementsFromExtract(FULL).filter((r) => r.kind === 'attachment');
    expect(rows.map((r) => r.label)).toEqual([
      'IRS determination letter',
      'Board roster',
      '12pt font',
    ]);
  });

  it('maps review criteria only when the parser surfaces them', () => {
    const rows = buildRequirementsFromExtract(FULL).filter((r) => r.kind === 'review_criterion');
    expect(rows.map((r) => r.label)).toEqual(['Impact', 'Feasibility']);
  });

  it('yields only present kinds for a partial extract', () => {
    const rows = buildRequirementsFromExtract(
      baseInput({ extract: { timeline: { application_deadline: '2026-08-01' } } }),
    );
    expect(rows.every((r) => r.kind === 'deadline')).toBe(true);
    expect(rows).toHaveLength(1);
  });

  it('reads criteria from the eligibility_trail surface when present', () => {
    const rows = buildRequirementsFromExtract(
      baseInput({
        eligibility: {
          eligibility_trail: {
            criteria: [{ label: 'Trail criterion', reason: 'r', citation: null }],
          },
        },
      }),
    ).filter((r) => r.kind === 'eligibility');
    expect(rows.map((r) => r.label)).toEqual(['Trail criterion']);
  });
});
