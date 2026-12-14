import { describe, expect, it, vi } from 'vitest';
import { requestPhilDonorTurn } from './philDonorTurn';

const validEnvelope = {
  version: 'PhilV3Envelope',
  status: 'completed',
  skill: { name: 'assist', version: '3.0', approvalClass: 'read_only' },
  message: {
    text: 'Your 2026 deductible total is $720.00 across 2 501(c)(3) gifts [aggregate:list_my_tax_receipts].',
    reasoningSummary: null,
    evidence: {
      citations: [
        {
          kind: 'aggregate',
          table: 'donations',
          field: null,
          recordId: null,
          label: 'list_my_tax_receipts',
          value: '$720.00',
        },
      ],
      verdict: {
        enforced: false,
        ok: true,
        reason: null,
        factualClaimCount: 1,
        citedClaimCount: 1,
        valueFidelity: {
          enforced: false,
          resolved: false,
          ok: true,
          claims: [],
          divergentClaimKeys: [],
        },
      },
    },
  },
  artifacts: { taskActions: [], draftAction: null, cards: [] },
  meta: {
    runId: 'cid-donor-1',
    sessionId: 'conv-donor-1',
    channel: 'web',
    modelId: null,
    provider: 'anthropic',
    latencyMs: 120,
  },
};

describe('requestPhilDonorTurn', () => {
  it('invokes phil chat with callerScope donor_portal and validates the envelope', async () => {
    const invokeChat = vi.fn().mockResolvedValue({ data: validEnvelope, error: null });

    const res = await requestPhilDonorTurn(invokeChat, {
      prompt: 'Summarize my 2026 tax receipts for my CPA',
      nonprofitId: null,
      conversationId: 'conv-donor-1',
      history: [{ role: 'user', content: 'Hi Phil' }],
    });

    expect(res.error).toBeNull();
    expect(res.envelope?.message.text).toContain('$720.00');
    expect(invokeChat).toHaveBeenCalledWith({
      action: 'chat',
      callerScope: 'donor_portal',
      pageContext: 'giving',
      prompt: 'Summarize my 2026 tax receipts for my CPA',
      history: [{ role: 'user', content: 'Hi Phil' }],
      conversationId: 'conv-donor-1',
      clientDebugId: null,
      providerHint: 'anthropic',
      stream: false,
    });
  });

  it('forwards explicit nonprofitId when scoped to one supported organization', async () => {
    const invokeChat = vi.fn().mockResolvedValue({ data: validEnvelope, error: null });
    await requestPhilDonorTurn(invokeChat, {
      prompt: 'Give $250 monthly to Narika',
      nonprofitId: 'np-narika',
    });

    expect(invokeChat).toHaveBeenCalledWith(
      expect.objectContaining({
        callerScope: 'donor_portal',
        nonprofitId: 'np-narika',
      }),
    );
  });

  it('returns transport errors and rejects malformed envelopes cleanly', async () => {
    const failing = vi.fn().mockResolvedValue({ data: null, error: new Error('Network down') });
    const failRes = await requestPhilDonorTurn(failing, { prompt: 'Receipts?' });
    expect(failRes.envelope).toBeNull();
    expect(failRes.error?.message).toBe('Network down');

    const malformed = vi.fn().mockResolvedValue({ data: { unexpected: true }, error: null });
    const badRes = await requestPhilDonorTurn(malformed, { prompt: 'Receipts?' });
    expect(badRes.envelope).toBeNull();
    expect(badRes.error?.message).toContain('unexpected response shape');
  });
});
