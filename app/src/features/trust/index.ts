/**
 * @module features/trust — IRS-backed registry UX + public verification ledger.
 */
export { tierGlanceLabel, TRUST_TOOLTIP_REGISTRY } from './copy/trustCopy';
export { default as PublicVerificationPage } from './PublicVerificationPage';
export { PublicRecordsTrustPanel } from './components/PublicRecordsTrustPanel';
export { VerificationAttestationTable } from './components/VerificationAttestationTable';
export { useNonprofitTrustSnapshot } from './hooks/useNonprofitTrustSnapshot';
export type { TrustSnapshot } from './hooks/useNonprofitTrustSnapshot';
export { verificationPublicApi } from '@api/domains/verificationPublic';
export type {
  VerificationAttestationRow,
  NonprofitTrustSignalsRow,
} from '@api/domains/verificationPublic';
export { normalizeEinDigits, formatEinDisplay } from './utils/normalizeEin';
