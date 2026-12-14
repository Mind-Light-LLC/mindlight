/**
 * @module features/verification — workspace verification and compliance surface.
 * First-class trust page: live status strip, org and identity verify cards,
 * go-live gates and the unlocks strip (see verificationCustomComponents).
 * The step checklist, world view and score ladder components were deleted
 * 2026-09-01 (cell D0.3): nothing mounted them. Read-only with respect to
 * gates (WS2 of donations v1 owns enforcement).
 *
 * `compliance/` runs the obligation engine (`@mindlight/compliance`) against the
 * organization's own records. The engine is pure and lives outside this
 * feature; only the fetch and the row coercion belong here.
 */
export { VerificationView } from './VerificationView';
export type { VerificationViewProps } from './VerificationView';
export { TextPhilCard } from './components/TextPhilCard';
export { buildPosture, useCompliancePosture } from './compliance/useCompliancePosture';
export type { CompliancePostureState } from './compliance/useCompliancePosture';
