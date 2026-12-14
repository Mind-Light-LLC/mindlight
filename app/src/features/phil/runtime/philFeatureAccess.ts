/**
 * Client accessor for the Phil feature access matrix (read / write / governance
 * per workspace feature). Reads the generated mirror of PHIL_FEATURE_ACCESS
 * (source of truth: supabase/functions/_shared/philCapabilityManifest.ts).
 *
 * The workspace UI calls getPhilAccess to decide whether to render a
 * Draft-with-Phil affordance and an approval strip for a tab. Distinct from the
 * edge _shared/philAccess.ts, which checks nonprofit membership.
 */
import {
  PHIL_FEATURE_ACCESS,
  type PhilFeatureAccess,
  type PhilWriteLevel,
} from './philManifest.generated';

/** Returned for unknown features: scoped read, no writes. Never throws, never permissive. */
const DENY_ALL: PhilFeatureAccess = { capabilityKey: 'org.strategy', read: 'scoped', writes: [] };

/** Access entry for a workspace feature id; a safe deny-all for unknown ids. */
export function getPhilAccess(featureId: string): PhilFeatureAccess {
  return PHIL_FEATURE_ACCESS[featureId] ?? DENY_ALL;
}

/** Whether Phil has any write affordance in this feature (drives the in-tab UI). */
export function philCanWrite(featureId: string): boolean {
  return getPhilAccess(featureId).writes.length > 0;
}

/** Granted write level for a (feature, action) pair; 'none' when not granted. */
export function philWriteLevel(featureId: string, action: string): PhilWriteLevel {
  const write = getPhilAccess(featureId).writes.find((candidate) => candidate.action === action);
  return write ? write.level : 'none';
}

export type { PhilFeatureAccess, PhilWriteLevel };
