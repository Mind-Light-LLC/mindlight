/**
 * The restriction an award actually carries, read from what the org recorded.
 *
 * Awards have no restriction column yet. The award form writes the chosen kind at
 * the start of the record's notes ("Program Restricted · Report due ...") and as
 * "Restriction: <kind>" on each milestone it seeds. This reads those back. When
 * neither says anything, the answer is null and the screen says so; it never
 * assumes a kind. No em dashes.
 */
export const AWARD_RESTRICTIONS = [
  'Unrestricted',
  'Program Restricted',
  'Time Restricted',
] as const;

export type AwardRestrictionKind = (typeof AWARD_RESTRICTIONS)[number];

export const RESTRICTION_NOT_RECORDED = 'Restriction not recorded';

function kindAtStart(text: string | null | undefined): AwardRestrictionKind | null {
  const clean = typeof text === 'string' ? text.trim().replace(/^Restriction:\s*/i, '') : '';
  if (!clean) return null;
  // Longest first so "Program Restricted" never matches a shorter kind by prefix.
  const kinds = [...AWARD_RESTRICTIONS].sort((a, b) => b.length - a.length);
  return kinds.find((kind) => clean === kind || clean.startsWith(`${kind} `)) ?? null;
}

export function recordedRestriction(
  notes: string | null | undefined,
  milestoneDescriptions: ReadonlyArray<string | null | undefined> = [],
): AwardRestrictionKind | null {
  const fromNotes = kindAtStart(notes);
  if (fromNotes) return fromNotes;
  for (const description of milestoneDescriptions) {
    const found = kindAtStart(description);
    if (found) return found;
  }
  return null;
}

export function restrictionLabel(restriction: AwardRestrictionKind | null): string {
  return restriction ?? RESTRICTION_NOT_RECORDED;
}
