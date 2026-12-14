/**
 * Phil v1 Slice 6 (PHIL-V1-6-CONSENT-TRACES): own-model groundwork.
 *
 * Pure, zero-I/O capture of approval and edit traces on Phil drafts when the
 * organization has `phil.training_consent` enabled. That flag lives in
 * `public.org_feature_flags` (`enabled` literally true, `deleted_at` null).
 * It is not `nonprofits.team_settings`. Default is off: when `consentEnabled`
 * is not literally `true`, `captureTrainingTrace` returns `null`.
 *
 * Callers must pass `trainingConsentFromFlagEnabled(row.enabled)` from that
 * flag row. Do not invent a second boolean.
 *
 * Additive only: `trainingEligible` is always `false` because nothing captured
 * here is used for model training.
 */

/** The org_feature_flags key miners, Settings, and this module share. */
export const PHIL_TRAINING_CONSENT_FLAG = 'phil.training_consent';

/**
 * True only for the boolean true stored on org_feature_flags.enabled.
 * A missing row, false, or the string "true" is off, matching the miners.
 */
export function trainingConsentFromFlagEnabled(enabled: unknown): boolean {
  return enabled === true;
}

export type TrainingTraceOutcome = 'approved_as_is' | 'approved_with_edit' | 'declined';

export interface TrainingTraceDraftInput {
  readonly nonprofitId: string;
  readonly workItemId: string;
  readonly capabilityKey: string;
  readonly originalDraft: string;
  readonly finalText: string;
  readonly outcome: 'approved' | 'declined';
  readonly actorUserId: string;
  readonly recordedAt: string;
  readonly consentEnabled: boolean;
}

export interface TrainingTraceRecord {
  readonly nonprofitId: string;
  readonly workItemId: string;
  readonly capabilityKey: string;
  readonly outcome: TrainingTraceOutcome;
  readonly originalHash: string;
  readonly finalHash: string;
  readonly edited: boolean;
  readonly editDistanceChars: number;
  readonly originalDraft: string;
  readonly finalText: string;
  readonly actorUserId: string;
  readonly recordedAt: string;
  readonly trainingEligible: false;
}

const FNV_OFFSET_BASIS_64 = 0xcbf29ce484222325n;
const FNV_PRIME_64 = 0x100000001b3n;
const FNV_MASK_64 = 0xffffffffffffffffn;

/** Deterministic 64-bit FNV-1a hex digest for synchronous trace hashing. */
export function hashTraceText(text: string): string {
  let hash = FNV_OFFSET_BASIS_64;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= BigInt(text.charCodeAt(i));
    hash = (hash * FNV_PRIME_64) & FNV_MASK_64;
  }
  return hash.toString(16).padStart(16, '0');
}

/** Character-level Levenshtein edit distance after trimming common prefix and suffix. */
export function computeEditDistanceChars(left: string, right: string): number {
  if (left === right) return 0;
  let start = 0;
  const minLen = Math.min(left.length, right.length);
  while (start < minLen && left.charCodeAt(start) === right.charCodeAt(start)) {
    start += 1;
  }
  let leftEnd = left.length;
  let rightEnd = right.length;
  while (
    leftEnd > start &&
    rightEnd > start &&
    left.charCodeAt(leftEnd - 1) === right.charCodeAt(rightEnd - 1)
  ) {
    leftEnd -= 1;
    rightEnd -= 1;
  }
  const a = left.slice(start, leftEnd);
  const b = right.slice(start, rightEnd);
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    const aCode = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j += 1) {
      const cost = aCode === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return prev[b.length];
}

/**
 * Capture a structured approval or edit trace when and only when the organization
 * has opted in (`consentEnabled === true`). Always sets `trainingEligible: false`.
 */
export function captureTrainingTrace(input: TrainingTraceDraftInput): TrainingTraceRecord | null {
  if (input.consentEnabled !== true) {
    return null;
  }
  const nonprofitId = input.nonprofitId.trim();
  const workItemId = input.workItemId.trim();
  const capabilityKey = input.capabilityKey.trim();
  const actorUserId = input.actorUserId.trim();
  if (!nonprofitId || !workItemId || !capabilityKey || !actorUserId) {
    return null;
  }

  const normalizedOriginal = input.originalDraft.trim();
  const normalizedFinal = input.finalText.trim();
  const edited = normalizedOriginal !== normalizedFinal;
  const outcome: TrainingTraceOutcome =
    input.outcome === 'declined' ? 'declined' : edited ? 'approved_with_edit' : 'approved_as_is';

  return {
    nonprofitId,
    workItemId,
    capabilityKey,
    outcome,
    originalHash: hashTraceText(normalizedOriginal),
    finalHash: hashTraceText(normalizedFinal),
    edited,
    editDistanceChars: computeEditDistanceChars(normalizedOriginal, normalizedFinal),
    originalDraft: input.originalDraft,
    finalText: input.finalText,
    actorUserId,
    recordedAt: input.recordedAt,
    trainingEligible: false,
  };
}
