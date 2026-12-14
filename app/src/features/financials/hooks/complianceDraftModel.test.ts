import { describe, expect, it } from 'vitest';
import { toComplianceDraft } from './complianceDraftModel';

describe('compliance narrative boundary', () => {
  it('allowlists narrative fields and drops every model verdict', () => {
    expect(
      toComplianceDraft({
        complianceScore: 98,
        scoreLabel: 'Excellent',
        auditRiskExplanation: 'No risk',
        riskFlags: [{ severity: 'high' }],
        functionalExpenseAnalysis: { programRatio: 99 },
        lineCommentary: [{ insight: 'Healthy' }],
        recommendations: ['File now'],
        scheduleRequirements: ['Schedule X'],
        partIIINarrative: 'Draft for review.',
        _dbId: 'model-invented-id',
      }),
    ).toEqual({ partIIINarrative: 'Draft for review.', partIIIDrafts: [] });
  });

  it('normalizes stored narrative history without leaking stored verdicts', () => {
    expect(
      toComplianceDraft({
        compliance_score: 100,
        score_label: 'Excellent',
        part_iii_narrative: 'Edited draft.',
        part_iii_drafts: [
          null,
          { text: 5 },
          {
            text: 'Earlier draft',
            timestamp: '2026-09-10T00:00:00Z',
            source: 'rewrite',
            tone: 'concise',
            complianceScore: 99,
          },
        ],
      }),
    ).toEqual({
      partIIINarrative: 'Edited draft.',
      partIIIDrafts: [
        {
          text: 'Earlier draft',
          timestamp: '2026-09-10T00:00:00Z',
          source: 'rewrite',
          tone: 'concise',
        },
      ],
    });
  });

  it.each([null, [], 'Excellent', { complianceScore: 100 }, { partIIINarrative: 99 }])(
    'rejects missing or malformed narrative data: %j',
    (value) => {
      expect(toComplianceDraft(value)).toBeNull();
    },
  );

  it('preserves a user-cleared stored narrative', () => {
    expect(toComplianceDraft({ part_iii_narrative: '' })).toEqual({
      partIIINarrative: '',
      partIIIDrafts: [],
    });
  });
});
