import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchProxyMock = vi.hoisted(() => vi.fn());

vi.mock('./aiProxyHeaders', () => ({
  fetchAiProxyJson: fetchProxyMock,
}));

const {
  ANALYSIS_UNAVAILABLE_LABEL,
  generateComplianceAnalysis,
  isComplianceAnalysisUnavailable,
  rewriteNarrative,
} = await import('./aiService');

describe('isComplianceAnalysisUnavailable', () => {
  beforeEach(() => {
    fetchProxyMock.mockReset();
  });

  it('recognises the in-memory fallback by its explicit flag', () => {
    expect(isComplianceAnalysisUnavailable({ analysisUnavailable: true })).toBe(true);
  });

  it('recognises a row read back from the database by its snake_case label', () => {
    expect(
      isComplianceAnalysisUnavailable({
        compliance_score: 0,
        score_label: ANALYSIS_UNAVAILABLE_LABEL,
        audit_risk_level: 'Unknown',
      }),
    ).toBe(true);
  });

  it('recognises the camelCase label too', () => {
    expect(isComplianceAnalysisUnavailable({ scoreLabel: ANALYSIS_UNAVAILABLE_LABEL })).toBe(true);
  });

  it('leaves a real analysis alone, including a genuine score of zero', () => {
    expect(
      isComplianceAnalysisUnavailable({
        compliance_score: 0,
        score_label: 'Needs attention',
        audit_risk_level: 'High',
      }),
    ).toBe(false);
  });

  it('treats nothing at all as not-a-failure, so a fresh org still analyses', () => {
    expect(isComplianceAnalysisUnavailable(null)).toBe(false);
    expect(isComplianceAnalysisUnavailable(undefined)).toBe(false);
  });

  it('routes generateComplianceAnalysis and rewriteNarrative through fetchAiProxyJson', async () => {
    fetchProxyMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ partIIINarrative: 'Sovereign 990 draft.' }) }],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const analysis = await generateComplianceAnalysis({
      nonprofit: { id: 'org-1', name: 'Bay Pantry' },
      data990: { totalRevenue: 120000, totalExpenses: 100000, programExpenses: 82000 },
    });
    expect(analysis.partIIINarrative).toBe('Sovereign 990 draft.');

    fetchProxyMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'down' }), { status: 503 }),
    );
    const fallback = await generateComplianceAnalysis({
      nonprofit: { id: 'org-1' },
      data990: {
        totalExpenses: 100,
        programExpenses: 80,
        managementExpenses: 10,
        fundraisingExpenses: 10,
      },
    });
    expect(isComplianceAnalysisUnavailable(fallback)).toBe(true);

    fetchProxyMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '  Concise sovereign rewrite.  ' }] } }],
        }),
        { status: 200 },
      ),
    );
    const rewritten = await rewriteNarrative({
      narrative: 'Original narrative.',
      tone: 'concise',
    });
    expect(rewritten).toBe('Concise sovereign rewrite.');
  });
});
