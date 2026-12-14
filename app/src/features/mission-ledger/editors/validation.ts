/**
 * Mission Ledger field validation rules.
 *
 * Bounded text limits live here so the UI feedback loop matches the
 * MISSION_LEDGER.md §5.1 contract on the bundled context pack (mission 800,
 * pillar description 200, aspiration statement 280). The DB does not enforce
 * these — they are product-shape bounds the UI guards against so prompts stay
 * predictable in token budget.
 */

export const FIELD_LIMITS = {
  missionStatement: 800,
  visionStatement: 400,
  theoryOfChange: 800,
  problemStatement: 600,
  primaryPopulation: 240,
  geographicScope: 240,
  pillarName: 64,
  pillarSlug: 64,
  pillarDescription: 200,
  aspirationTitle: 120,
  aspirationDescription: 280,
  aspirationMetric: 160,
  aspirationHorizon: 60,
  voiceTone: 180,
  voiceStyleNotes: 600,
  voiceExample: 240,
} as const;

export type FieldLimitKey = keyof typeof FIELD_LIMITS;

export function isTooLong(value: string | null | undefined, key: FieldLimitKey): boolean {
  if (!value) return false;
  return value.length > FIELD_LIMITS[key];
}

/** Returns null when valid; otherwise a human-readable error message. */
export function validateField(
  value: string | null | undefined,
  key: FieldLimitKey,
  options: { required?: boolean; label?: string } = {},
): string | null {
  const label = options.label ?? key;
  const trimmed = (value ?? '').trim();
  if (options.required && trimmed.length === 0) {
    return `${label} is required.`;
  }
  if (isTooLong(value ?? '', key)) {
    return `${label} must be ${FIELD_LIMITS[key]} characters or fewer.`;
  }
  return null;
}

/** Slug guard for pillars: lowercase, dash-separated, alphanumeric. */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, FIELD_LIMITS.pillarSlug);
}

/** Pillar count bounds per the schema spec (3 to 9). */
export const PILLAR_COUNT_BOUNDS = { min: 3, max: 9 } as const;
