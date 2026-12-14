/**
 * @module features/auth/createAccount/participationPreset
 *
 * The donor door is also the volunteer door, and one person can be both. The
 * relationship question can hand the person on with one of these already
 * ticked (`?as=volunteer`), so "I volunteer" never makes them re-answer it.
 * The chosen keys are stored on the principal as `metadata.participation`.
 */

export type ParticipationKey = 'donor' | 'volunteer';

export const PARTICIPATION_KEYS: readonly ParticipationKey[] = ['donor', 'volunteer'];

export type ParticipationPreset = 'give' | 'volunteer' | 'both';

export type ParticipationChoice = Record<ParticipationKey, boolean>;

const PRESET_SET = new Set<string>(['give', 'volunteer', 'both']);

export function parseParticipationPreset(
  value: string | null | undefined,
): ParticipationPreset | null {
  const clean = (value ?? '').trim().toLowerCase();
  return PRESET_SET.has(clean) ? (clean as ParticipationPreset) : null;
}

/** Giving is the default, because that is what the donor door has always meant. */
export function participationFromPreset(preset: ParticipationPreset | null): ParticipationChoice {
  switch (preset) {
    case 'volunteer':
      return { donor: false, volunteer: true };
    case 'both':
      return { donor: true, volunteer: true };
    case 'give':
    default:
      return { donor: true, volunteer: false };
  }
}
