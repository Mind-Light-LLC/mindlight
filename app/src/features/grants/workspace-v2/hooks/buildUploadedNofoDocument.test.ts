import { describe, it, expect } from 'vitest';
import {
  buildUploadedNofoDocument,
  describeCoverageGap,
  type BuildUploadedNofoDocumentInput,
} from './buildUploadedNofoDocument';

function input(
  overrides: Partial<BuildUploadedNofoDocumentInput> = {},
): BuildUploadedNofoDocumentInput {
  return {
    file: { name: 'hrsa-nofo-2026.pdf', size: 2_400_000 },
    pageCount: 64,
    charCount: 118_400,
    applicationId: 'app-1',
    grantTitle: 'Rural Health Outreach',
    parseResult: {
      grant: { deadline: '2026-05-01' },
      intake: {
        hasApplicationTasks: true,
        narrativePromptCount: 7,
        financialPromptCount: 2,
        meetingQuestionsCount: 11,
        keyRequirementCount: 23,
        requiredDocumentCount: 9,
        hiddenRequirementCount: 3,
        deadline: '2026-05-01',
        coverage: {
          totalChars: 118_400,
          charsRead: 118_400,
          chunkCount: 5,
          chunksFailed: 0,
          complete: true,
        },
      },
    },
    milestoneCount: 4,
    eligibility: {
      isEligible: true,
      warnings: ['Cost share required'],
      eligibility_criteria: ['501(c)(3)', 'Rural service area'],
    },
    eligibilityError: null,
    uploadedAt: '2026-07-21T12:00:00.000Z',
    ...overrides,
  };
}

describe('buildUploadedNofoDocument', () => {
  it('carries the document identity and every extracted count', () => {
    const doc = buildUploadedNofoDocument(input());

    expect(doc.fileName).toBe('hrsa-nofo-2026.pdf');
    expect(doc.pageCount).toBe(64);
    expect(doc.grantTitle).toBe('Rural Health Outreach');
    expect(doc.deadline).toBe('2026-05-01');
    expect(doc.extracted).toEqual({
      requirements: 23,
      requiredDocuments: 9,
      hiddenRequirements: 3,
      narrativePrompts: 7,
      financialPrompts: 2,
      funderQuestions: 11,
      milestones: 4,
      eligibilityCriteria: 2,
      eligibilityWarnings: 1,
    });
    expect(doc.isEligible).toBe(true);
    expect(doc.coverage?.complete).toBe(true);
  });

  it('falls back to the grant row deadline when intake omits one', () => {
    const doc = buildUploadedNofoDocument(
      input({ parseResult: { grant: { deadline: '2026-09-30' }, intake: {} } }),
    );
    expect(doc.deadline).toBe('2026-09-30');
  });

  it('reports no coverage when the deployed edge function is older than this bundle', () => {
    const doc = buildUploadedNofoDocument(
      input({ parseResult: { grant: {}, intake: { narrativePromptCount: 3 } } }),
    );
    expect(doc.coverage).toBeNull();
    expect(doc.extracted.narrativePrompts).toBe(3);
    expect(doc.extracted.requirements).toBe(0);
  });

  it('records a null eligibility verdict when the check did not finish', () => {
    const doc = buildUploadedNofoDocument(
      input({ eligibility: null, eligibilityError: 'Eligibility unavailable' }),
    );
    expect(doc.isEligible).toBeNull();
    expect(doc.eligibilityError).toBe('Eligibility unavailable');
  });
});

describe('describeCoverageGap', () => {
  it('stays silent when the whole document was read', () => {
    expect(describeCoverageGap(buildUploadedNofoDocument(input()))).toBeNull();
  });

  it('names the failed sections when a window could not be read', () => {
    const doc = buildUploadedNofoDocument(
      input({
        parseResult: {
          grant: {},
          intake: {
            coverage: {
              totalChars: 100_000,
              charsRead: 60_000,
              chunkCount: 5,
              chunksFailed: 2,
              complete: false,
            },
          },
        },
      }),
    );
    expect(describeCoverageGap(doc)).toContain('2 sections of 5 could not be read');
  });

  it('states the percentage read when the document overflowed the window ceiling', () => {
    const doc = buildUploadedNofoDocument(
      input({
        parseResult: {
          grant: {},
          intake: {
            coverage: {
              totalChars: 400_000,
              charsRead: 240_000,
              chunkCount: 8,
              chunksFailed: 0,
              complete: false,
            },
          },
        },
      }),
    );
    expect(describeCoverageGap(doc)).toContain('60%');
  });

  it('admits when coverage is unknown rather than implying a full read', () => {
    const doc = buildUploadedNofoDocument(input({ parseResult: { grant: {}, intake: {} } }));
    expect(describeCoverageGap(doc)).toContain('could not confirm');
  });
});
