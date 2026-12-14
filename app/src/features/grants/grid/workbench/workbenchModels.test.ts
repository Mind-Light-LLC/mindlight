import { describe, expect, it } from 'vitest';
import type { EnrichedApplicationRow } from '../../workspace-v2/portfolio/applicationDisplay';
import {
  CANONICAL_SECTIONS,
  PIPELINE_STAGES,
  URGENCY_FILTERS,
  buildDeadlinePrepDraft,
  buildPipelineBriefDraft,
  buildSectionPortalDraft,
  countSectionWords,
  hydrateSectionState,
  matchesUrgency,
  nextApplicationStage,
  nextSectionStatus,
  nextStageOf,
  readRawAnswersMap,
  resolvePipelineStage,
} from './workbenchModels';

const sampleRow = {
  id: 'app-1',
  status: 'saved',
  amount_requested: 90_000,
  grant_opportunity: {
    title: 'Youth Arts Opportunity',
    funder_name: 'Fremont Foundation',
    deadline: '2026-12-10',
  },
} as unknown as EnrichedApplicationRow;

describe('workbenchModels', () => {
  it('evaluates urgency windows, next stages, and deadline prep payloads', () => {
    expect(URGENCY_FILTERS).toHaveLength(4);
    expect(matchesUrgency(-2, true, 'overdue')).toBe(true);
    expect(matchesUrgency(5, false, 'next_14')).toBe(true);
    expect(matchesUrgency(25, false, 'next_14')).toBe(false);
    expect(matchesUrgency(25, false, 'next_60')).toBe(true);
    expect(matchesUrgency(null, false, 'all')).toBe(true);
    expect(matchesUrgency(null, false, 'overdue')).toBe(false);

    expect(nextApplicationStage('saved')).toEqual({
      nextStatus: 'in_progress',
      nextLabel: 'Drafting',
    });
    expect(nextApplicationStage('in_progress')).toEqual({
      nextStatus: 'in_review',
      nextLabel: 'In review',
    });
    expect(nextApplicationStage('in_review')).toEqual({
      nextStatus: 'submitted',
      nextLabel: 'Submitted',
    });
    expect(nextApplicationStage('submitted')).toBeNull();

    const prep = buildDeadlinePrepDraft(
      sampleRow,
      '10 days left',
      new Date('2026-11-30T00:00:00Z'),
    );
    expect(prep.eyebrowLabel).toBe('Grant Deadline Prep');
    expect(prep.artifactKind).toBe('grant-section');
  });

  it('maps pipeline stages, progressions, and pipeline status briefs', () => {
    expect(PIPELINE_STAGES).toEqual(['Researching', 'LOI', 'Drafting', 'Submitted', 'Awarded']);
    expect(resolvePipelineStage('saved')).toBe('Researching');
    expect(resolvePipelineStage('loi')).toBe('LOI');
    expect(resolvePipelineStage('in_progress')).toBe('Drafting');
    expect(resolvePipelineStage('submitted')).toBe('Submitted');
    expect(resolvePipelineStage('awarded')).toBe('Awarded');
    expect(resolvePipelineStage('declined')).toBeNull();
    expect(nextStageOf('Researching')).toBe('LOI');
    expect(nextStageOf('Awarded')).toBeNull();

    const brief = buildPipelineBriefDraft(
      'np-1',
      { Researching: 1, LOI: 0, Drafting: 0, Submitted: 0, Awarded: 0 },
      [{ row: sampleRow, stage: 'Researching' }],
    );
    expect(brief.kind).toBe('donor_brief');
    expect(brief.fallbackBody).toContain('Researching: 1');
  });

  it('hydrates canonical narrative sections, cycles status, and builds section portal payloads', () => {
    expect(CANONICAL_SECTIONS).toHaveLength(5);
    expect(countSectionWords('  three clear words  ')).toBe(3);
    expect(countSectionWords('   ')).toBe(0);
    expect(readRawAnswersMap(null)).toEqual({});
    expect(nextSectionStatus('not_started')).toBe('drafting');
    expect(nextSectionStatus('done')).toBe('not_started');

    const map = readRawAnswersMap({
      custom_key: { title: 'Program Design', content: 'Weekly casework', status: 'in_review' },
    });
    expect(hydrateSectionState(map, CANONICAL_SECTIONS[1])).toEqual({
      content: 'Weekly casework',
      status: 'in_review',
      sourceKey: 'custom_key',
    });

    const draft = buildSectionPortalDraft(sampleRow, CANONICAL_SECTIONS[0], '', [
      'Mission statement',
    ]);
    expect(draft.bodyLabel).toBe('Grant Narrative Section');
    expect(draft.citations).toContain('Reusable Answer Library: Mission statement');
  });
});
