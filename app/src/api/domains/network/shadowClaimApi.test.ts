import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      functions: {
        invoke: (...args: unknown[]) => invokeMock(...args),
      },
    },
  },
}));

const { MAGIC_PACKET_EDGE_FN, claimShadowMagicPacket, readMagicPacketByToken, replyToMagicPacket } =
  await import('./index');

beforeEach(() => {
  invokeMock.mockReset();
});

describe('shadowClaimApi and network domain barrel', () => {
  it('validates rawToken and principalId UUID before invoking claim_shadow', async () => {
    const missingToken = await claimShadowMagicPacket({
      rawToken: '   ',
      principalId: '11111111-2222-4333-8444-555555555555',
    });
    expect(missingToken.data).toBeNull();
    expect(missingToken.error?.message).toMatch(/valid magic packet token/i);
    expect(invokeMock).not.toHaveBeenCalled();

    const invalidPrincipal = await claimShadowMagicPacket({
      rawToken: 'mlwi_validHighEntropyToken_987654321',
      principalId: 'not-a-uuid',
    });
    expect(invalidPrincipal.data).toBeNull();
    expect(invalidPrincipal.error?.message).toMatch(/valid claimed workspace principal/i);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('invokes network-magic-packet with claim_shadow and returns upgraded claim metadata', async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        threadId: 'thread-claim-1',
        nonprofitId: 'mind-light-test-nonprofit',
        claimedPrincipalId: '11111111-2222-4333-8444-555555555555',
        principalKind: 'foundation',
        status: 'claimed',
        upgradedAccessGrantIds: ['grant-access-1'],
        linkedClarificationThreadId: 'clarif-thread-1',
        claimedAt: '2026-12-09T19:00:00.000Z',
      },
      error: null,
    });

    const res = await claimShadowMagicPacket({
      rawToken: '  mlwi_validHighEntropyToken_987654321  ',
      principalId: '  11111111-2222-4333-8444-555555555555  ',
    });

    expect(res.error).toBeNull();
    expect(res.data?.status).toBe('claimed');
    expect(res.data?.claimedPrincipalId).toBe('11111111-2222-4333-8444-555555555555');
    expect(res.data?.upgradedAccessGrantIds).toEqual(['grant-access-1']);
    expect(res.data?.linkedClarificationThreadId).toBe('clarif-thread-1');
    expect(invokeMock).toHaveBeenCalledWith(MAGIC_PACKET_EDGE_FN, {
      body: {
        action: 'claim_shadow',
        token: 'mlwi_validHighEntropyToken_987654321',
        principalId: '11111111-2222-4333-8444-555555555555',
      },
    });
  });

  it('surfaces server refusal errors cleanly when unauthenticated or EIN mismatched', async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'Principal EIN does not match the sealed packet recipient EIN.' },
    });

    const res = await claimShadowMagicPacket({
      rawToken: 'mlwi_validHighEntropyToken_987654321',
      principalId: '11111111-2222-4333-8444-555555555555',
    });

    expect(res.data).toBeNull();
    expect(res.error?.message).toMatch(/EIN does not match/i);
  });

  it('enforces authorName and body bounds on replyToMagicPacket and token presence on read', async () => {
    const emptyRead = await readMagicPacketByToken('  ');
    expect(emptyRead.error?.message).toMatch(/valid magic packet token/i);

    const oversizedAuthor = await replyToMagicPacket({
      rawToken: 'mlwi_validHighEntropyToken_987654321',
      authorName: 'A'.repeat(121),
      body: 'Could you share the Form 990 schedule?',
    });
    expect(oversizedAuthor.error?.message).toMatch(/120 characters or fewer/i);

    const oversizedBody = await replyToMagicPacket({
      rawToken: 'mlwi_validHighEntropyToken_987654321',
      authorName: 'Elena Torres',
      body: 'Q'.repeat(2001),
    });
    expect(oversizedBody.error?.message).toMatch(/2000 characters or fewer/i);
    expect(invokeMock).not.toHaveBeenCalled();
  });
});
