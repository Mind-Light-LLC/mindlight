import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useVerificationSurfaceData, toVerificationFields } from './useVerificationSurfaceData';

const trustHookMock = vi.fn();
const listAttestationsMock = vi.fn();
const getSigningKeyMock = vi.fn();
const getPresenceMock = vi.fn();

vi.mock('@features/trust', () => ({
  useNonprofitTrustSnapshot: (ein: string | null | undefined) => trustHookMock(ein),
  normalizeEinDigits: (raw: string | null | undefined) => {
    const digits = (raw ?? '').replace(/\D+/g, '');
    return digits.length === 9 ? digits : null;
  },
  verificationPublicApi: {
    listActiveAttestationsByEinNorm: (ein: string) => listAttestationsMock(ein),
    getActiveSigningKey: () => getSigningKeyMock(),
  },
}));

vi.mock('@api/domains/publicMap', () => ({
  publicMapApi: {
    getPublicMapItemForNonprofit: (id: string) => getPresenceMock(id),
  },
}));

const NONPROFIT = {
  id: 'np-1',
  name: 'Test Org',
  verification_status: 'email_verified',
  ein: '12-3456789',
  status: 'active',
  charges_enabled: false,
  stripe_account_id: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  trustHookMock.mockReturnValue(null);
  listAttestationsMock.mockResolvedValue({ data: [], error: null });
  getSigningKeyMock.mockResolvedValue({ data: null, error: null });
  getPresenceMock.mockResolvedValue({ data: { is_published: true }, error: null });
});

describe('toVerificationFields', () => {
  it('coerces missing and mistyped fields to null', () => {
    expect(toVerificationFields(null)).toEqual({
      id: null,
      verification_status: null,
      allow_donations: null,
      charges_enabled: null,
      stripe_account_id: null,
      ein: null,
      status: null,
    });
    expect(toVerificationFields({ allow_donations: 'yes', charges_enabled: 1 })).toMatchObject({
      allow_donations: null,
      charges_enabled: null,
    });
  });
});

describe('useVerificationSurfaceData', () => {
  it('composes trust snapshot, attestations, and presence into the model', async () => {
    trustHookMock.mockReturnValue({
      trust_tier: 2,
      computed_at: '2026-06-01T00:00:00Z',
      ein_norm: '123456789',
    });
    listAttestationsMock.mockResolvedValue({
      data: [{ id: 'att-1', claim_type: 'x' }],
      error: null,
    });

    const { result } = renderHook(() => useVerificationSurfaceData(NONPROFIT));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.einDigits).toBe('123456789');
    expect(listAttestationsMock).toHaveBeenCalledWith('123456789');
    expect(getPresenceMock).toHaveBeenCalledWith('np-1');
    expect(result.current.attestations).toHaveLength(1);
    expect(result.current.model.score).toEqual({
      earned: true,
      trustTier: 2,
      computedAt: '2026-06-01T00:00:00Z',
    });
    expect(result.current.model.publicVisibility.enabled).toBe(true);
    expect(result.current.model.status).toBe('email_verified');
  });

  it('skips attestation reads and earns nothing when the org has no EIN', async () => {
    const { result } = renderHook(() => useVerificationSurfaceData({ ...NONPROFIT, ein: null }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.einDigits).toBeNull();
    expect(listAttestationsMock).not.toHaveBeenCalled();
    expect(result.current.model.score).toEqual({ earned: false });
    expect(result.current.attestationsFailed).toBe(false);
  });

  it('flags quiet per-source failures without blocking the model', async () => {
    getPresenceMock.mockRejectedValue(new Error('network down'));
    listAttestationsMock.mockResolvedValue({ data: null, error: new Error('rls') });

    const { result } = renderHook(() => useVerificationSurfaceData(NONPROFIT));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.presenceFailed).toBe(true);
    expect(result.current.attestationsFailed).toBe(true);
    expect(result.current.model.status).toBe('email_verified');
    expect(result.current.model.publicVisibility.reasons).toEqual(['No published map presence.']);
  });
});
