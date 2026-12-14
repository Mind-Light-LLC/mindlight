import { describe, expect, it } from 'vitest';
import {
  buildProgramSpineFromRow,
  programHasOutcomes,
  programHasBudget,
  bumpSpineRevision,
  spineCompletenessScore,
} from '@/lib/programSpineV1';
import {
  seedArtifactContentFromSpine,
  isArtifactTypePublishable,
  INTERNAL_ONLY_ARTIFACT_TYPES,
} from '@features/programs';

describe('programSpineV1', () => {
  it('lifts KPIs and budget from program row', () => {
    const spine = buildProgramSpineFromRow({
      id: 'p1',
      nonprofit_id: 'np1',
      name: 'Tutoring',
      budget: 50000,
      beneficiaries_served: 120,
      kpis: {
        schema_version: 1,
        targets: [{ metric: 'Students reading at grade level', target: '80%' }],
      },
      workspace_config: {
        program_spec_v1: { population_served: 'K-5 students' },
      },
    });
    expect(spine.profile.name).toBe('Tutoring');
    expect(spine.outcomes.kpis).toHaveLength(1);
    expect(spine.budget.total).toBe(50000);
    expect(spine.budget.currency).toBe('USD');
    expect(programHasOutcomes(spine)).toBe(true);
    expect(programHasBudget(spine)).toBe(true);
  });

  it('defaults budget currency from the org country, not a silent USD', () => {
    const spine = buildProgramSpineFromRow({
      id: 'p1',
      nonprofit_id: 'np1',
      name: 'Tutoring',
      budget: 1000,
      country: 'CA',
    });
    expect(spine.budget.currency).toBe('CAD');
  });

  it('derives budget currency from the joined nonprofits relation', () => {
    // Real callers reach the org jurisdiction via the PostgREST join
    // `nonprofits(jurisdiction_code, country)`, which lands on the row as a
    // nested array. The builder must read it instead of silently defaulting to
    // USD for a non-US org.
    const spine = buildProgramSpineFromRow({
      id: 'p1',
      nonprofit_id: 'np1',
      name: 'Tutoring',
      budget: 1000,
      nonprofits: [{ jurisdiction_code: 'CA', country: 'CA' }],
    });
    expect(spine.budget.currency).toBe('CAD');
  });

  it('derives KES for a Kenyan org joined relation', () => {
    const spine = buildProgramSpineFromRow({
      id: 'p1',
      nonprofit_id: 'np1',
      name: 'Tutoring',
      budget: 1000,
      nonprofits: [{ jurisdiction_code: 'KE', country: 'KE' }],
    });
    expect(spine.budget.currency).toBe('KES');
  });

  it('keeps a stored budget currency over the jurisdiction lookup', () => {
    const spine = buildProgramSpineFromRow({
      id: 'p1',
      nonprofit_id: 'np1',
      name: 'Tutoring',
      budget: 1000,
      country: 'CA',
      workspace_config: {
        program_spine_v1: { spineRevision: 1, budget: { currency: 'EUR', lines: [], total: 0 } },
      },
    });
    expect(spine.budget.currency).toBe('EUR');
  });

  it('re-derives the currency when the stored one is null (backfill contract)', () => {
    const spine = buildProgramSpineFromRow({
      id: 'p1',
      nonprofit_id: 'np1',
      name: 'Tutoring',
      budget: 1000,
      nonprofits: [{ jurisdiction_code: 'CA', country: 'CA' }],
      workspace_config: {
        program_spine_v1: { spineRevision: 1, budget: { currency: null, lines: [], total: 0 } },
      },
    });
    expect(spine.budget.currency).toBe('CAD');
  });

  it('bumps spine revision', () => {
    const spine = buildProgramSpineFromRow({
      id: 'p1',
      nonprofit_id: 'np1',
      name: 'Water',
      workspace_config: { program_spine_v1: { spineRevision: 2 } },
    });
    expect(bumpSpineRevision(spine).spineRevision).toBe(3);
  });

  it('scores spine completeness', () => {
    const sparse = buildProgramSpineFromRow({
      id: 'p1',
      nonprofit_id: 'np1',
      name: 'Sparse',
    });
    expect(spineCompletenessScore(sparse).percent).toBeLessThan(100);
    expect(spineCompletenessScore(sparse).missing.length).toBeGreaterThan(0);

    const full = buildProgramSpineFromRow({
      id: 'p1',
      nonprofit_id: 'np1',
      name: 'Full',
      budget: 1000,
      beneficiaries_served: 10,
      campaign_id: 'camp-1',
      kpis: { schema_version: 1, targets: [{ metric: 'Grad rate', target: '90%' }] },
      workspace_config: {
        program_spine_v1: {
          profile: {
            population: 'Youth',
            problemStatement: 'Gap',
            deliveryModel: 'Weekly',
          },
        },
      },
    });
    expect(spineCompletenessScore(full).percent).toBe(100);
  });
});

describe('seedArtifactFromSpine', () => {
  it('seeds program page from spine', () => {
    const spine = buildProgramSpineFromRow({
      id: 'p1',
      nonprofit_id: 'np1',
      name: 'Clean Water',
      beneficiaries_served: 400,
    });
    const { title, content } = seedArtifactContentFromSpine('program_page', spine);
    expect(title).toContain('Clean Water');
    expect(content.sections.some((s) => s.bodyMarkdown.includes('400'))).toBe(true);
  });
});

describe('programArtifactTypes', () => {
  it('blocks beneficiary roster from publish', () => {
    expect(INTERNAL_ONLY_ARTIFACT_TYPES.has('beneficiary_roster')).toBe(true);
    expect(isArtifactTypePublishable('beneficiary_roster')).toBe(false);
    expect(isArtifactTypePublishable('program_page')).toBe(true);
  });
});
