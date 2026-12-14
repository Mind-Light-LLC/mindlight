import { useEffect, useMemo, useState } from 'react';
import {
  normalizeEinDigits,
  useNonprofitTrustSnapshot,
  verificationPublicApi,
} from '@features/trust';
import type { VerificationAttestationRow } from '@features/trust';
import type { VerificationSigningKeyRow } from '@api/domains/verificationPublic';
import { publicMapApi } from '@api/domains/publicMap';
import {
  buildVerificationSurfaceModel,
  type MapPresenceInput,
  type NonprofitVerificationFields,
  type VerificationSurfaceModel,
} from '../projection/verificationProjection';

export type VerificationSurfaceData = {
  model: VerificationSurfaceModel;
  einDigits: string | null;
  attestations: VerificationAttestationRow[];
  signingKey: VerificationSigningKeyRow | null;
  attestationsFailed: boolean;
  presenceFailed: boolean;
  loading: boolean;
  mapPresence: MapPresenceInput | null;
};

/**
 * The dashboard passes `nonprofit` as an untyped record; this is the one place
 * the surface coerces it. Missing or mistyped fields read as null so the
 * projection fails closed (gates read as off) instead of crashing.
 */
export function toVerificationFields(
  nonprofit: Record<string, unknown> | null | undefined,
): NonprofitVerificationFields {
  const read = (key: string): unknown => (nonprofit ? nonprofit[key] : null);
  const str = (key: string): string | null => {
    const value = read(key);
    return typeof value === 'string' && value.length > 0 ? value : null;
  };
  const bool = (key: string): boolean | null => {
    const value = read(key);
    return typeof value === 'boolean' ? value : null;
  };
  return {
    id: str('id'),
    verification_status: str('verification_status'),
    allow_donations: bool('allow_donations'),
    charges_enabled: bool('charges_enabled'),
    stripe_account_id: str('stripe_account_id'),
    ein: str('ein'),
    status: str('status'),
  };
}

/** Composes the nonprofit row, trust snapshot, attestations, and map presence
 *  into projection inputs. Fetch failures set quiet per-source flags and never
 *  block the page (the status header always renders from the prop). */
export function useVerificationSurfaceData(
  nonprofit: Record<string, unknown> | null | undefined,
): VerificationSurfaceData {
  const fields = useMemo(() => toVerificationFields(nonprofit), [nonprofit]);
  const einDigits = normalizeEinDigits(fields.ein);
  const trustSnapshot = useNonprofitTrustSnapshot(fields.ein);

  const [attestations, setAttestations] = useState<VerificationAttestationRow[]>([]);
  const [signingKey, setSigningKey] = useState<VerificationSigningKeyRow | null>(null);
  const [mapPresence, setMapPresence] = useState<MapPresenceInput | null>(null);
  const [attestationsFailed, setAttestationsFailed] = useState(false);
  const [presenceFailed, setPresenceFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setAttestationsFailed(false);
    setPresenceFailed(false);

    const attestationLoad: Promise<void> = einDigits
      ? Promise.all([
          verificationPublicApi.listActiveAttestationsByEinNorm(einDigits),
          verificationPublicApi.getActiveSigningKey(),
        ])
          .then(([rowsRes, keyRes]) => {
            if (cancelled) return;
            if (rowsRes.error || keyRes.error) setAttestationsFailed(true);
            setAttestations(rowsRes.data ?? []);
            setSigningKey(keyRes.data ?? null);
          })
          .catch(() => {
            if (!cancelled) setAttestationsFailed(true);
          })
      : Promise.resolve(undefined).then(() => {
          if (!cancelled) {
            setAttestations([]);
            setSigningKey(null);
          }
        });

    const presenceLoad: Promise<void> = fields.id
      ? publicMapApi
          .getPublicMapItemForNonprofit(fields.id)
          .then((res) => {
            if (cancelled) return;
            if (res.error) setPresenceFailed(true);
            setMapPresence(res.data);
          })
          .catch(() => {
            if (!cancelled) setPresenceFailed(true);
          })
      : Promise.resolve(undefined).then(() => {
          if (!cancelled) setMapPresence(null);
        });

    void Promise.allSettled([attestationLoad, presenceLoad]).then(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [einDigits, fields.id]);

  const model = useMemo(
    () =>
      buildVerificationSurfaceModel({
        nonprofit: fields,
        trustSnapshot: trustSnapshot
          ? { trust_tier: trustSnapshot.trust_tier, computed_at: trustSnapshot.computed_at }
          : null,
        mapPresence,
      }),
    [fields, trustSnapshot, mapPresence],
  );

  return {
    model,
    einDigits,
    attestations,
    signingKey,
    attestationsFailed,
    presenceFailed,
    loading,
    mapPresence,
  };
}
