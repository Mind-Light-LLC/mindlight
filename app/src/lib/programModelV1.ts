/**
 * ProgramModelV1 — the confirmed program model descriptor.
 *
 * Stored at `nonprofit_programs.workspace_config.program_model_v1`. The spine
 * tables are the same for every organisation; this descriptor is the part that
 * differs: what they call the people they serve, which fields their intake
 * keeps, the vocabulary of what they deliver, and how tightly its records are
 * held. It is configuration, not people data: field LABELS live here, field
 * values never do.
 *
 * A draft of this shape is proposed by `deriveProgramModel` on the edge side
 * (supabase/functions/_shared/canonical/derive/), which reads the connector
 * profile corpus as evidence. A person reviews and confirms; only a confirmed
 * model is written. Keep the draft mirror below aligned with
 * `supabase/functions/_shared/canonical/derive/types.ts`, the same
 * mirror-by-convention as `programSpineV1.ts`.
 */

export const PROGRAM_MODEL_VERSION = 1 as const;

/** How much a derived element is worth trusting, weakest last. */
export type ProgramModelProvenance = 'authored' | 'observed' | 'archetype' | 'inferred';

export type ProgramModelArchetype = 'direct_service' | 'cohort' | 'episodic';

/**
 * Who may reach an individual record in this program. `open` is org-wide,
 * `restricted` adds oversight roles to assigned staff, `sealed` is assigned
 * staff only. Derivation never proposes `sealed`; only a person choosing it in
 * review puts it here.
 */
export type ProgramModelConfidentiality = 'open' | 'restricted' | 'sealed';

export interface ProgramModelField {
  /** Descriptor key, snake_case. The canonical field name where one exists. */
  key: string;
  /** What THIS organisation calls it. Their header wins over our name. */
  label: string;
  /** Canonical field type name. Their own columns arrive as 'string'. */
  type: string;
  provenance: ProgramModelProvenance;
}

export interface ProgramModelV1 {
  version: typeof PROGRAM_MODEL_VERSION;
  archetype: ProgramModelArchetype;
  /** What they call a person they serve: survivor, guest, participant. */
  personLabel: string;
  confidentiality: ProgramModelConfidentiality;
  fields: ProgramModelField[];
  /** The vocabulary of what they deliver: shelter night, grocery pickup. */
  serviceTypes: string[];
  /** Connector keys whose profiles informed the draft. Empty when blank-start. */
  sourceConnectors: string[];
  /** Plain-sentence limits carried from derivation, kept for the record. */
  gaps: string[];
  /** ISO timestamp of the human confirmation this write records. */
  confirmedAt: string;
}

/** One derived value plus why the deriver believes it. Mirror of `Derived<T>`. */
export interface ProgramModelDerived<T> {
  value: T;
  provenance: ProgramModelProvenance;
  evidence: string[];
}

/** Mirror of the edge `ProgramModelDraft`, as it arrives over the wire. */
export interface ProgramModelDraft {
  version: 1;
  archetype: ProgramModelDerived<ProgramModelArchetype>;
  personLabel: ProgramModelDerived<string>;
  nouns: ProgramModelDerived<string[]>;
  enrollmentFields: Array<{
    key: string;
    label: string;
    type: string;
    provenance: ProgramModelProvenance;
    evidence: string[];
  }>;
  serviceTypes: ProgramModelDerived<string[]>;
  confidentiality: ProgramModelDerived<'open' | 'restricted'>;
  gaps: string[];
  matchedConnectors: string[];
  unclaimedHeaders: string[];
}

const ARCHETYPES: readonly ProgramModelArchetype[] = ['direct_service', 'cohort', 'episodic'];
const CONFIDENTIALITY: readonly ProgramModelConfidentiality[] = ['open', 'restricted', 'sealed'];
const PROVENANCE: readonly ProgramModelProvenance[] = [
  'authored',
  'observed',
  'archetype',
  'inferred',
];

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function stringList(value: unknown, cap: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, cap);
}

/**
 * Parse a stored descriptor at the boundary. Returns null for anything that is
 * not a v1 model, so callers render the empty state instead of a broken one.
 *
 * Fail-closed on privacy: an unrecognised `confidentiality` value parses as
 * `restricted`, never as `open`. A typo in stored config must not widen who can
 * reach a record; the reverse error only inconveniences.
 */
export function parseProgramModelV1(raw: unknown): ProgramModelV1 | null {
  const record = asRecord(raw);
  if (!record || record.version !== PROGRAM_MODEL_VERSION) return null;
  if (typeof record.personLabel !== 'string' || !record.personLabel.trim()) return null;

  const archetypeRaw = record.archetype;
  const archetype = ARCHETYPES.includes(archetypeRaw as ProgramModelArchetype)
    ? (archetypeRaw as ProgramModelArchetype)
    : 'direct_service';

  const confidentiality = CONFIDENTIALITY.includes(
    record.confidentiality as ProgramModelConfidentiality,
  )
    ? (record.confidentiality as ProgramModelConfidentiality)
    : 'restricted';

  const fields: ProgramModelField[] = Array.isArray(record.fields)
    ? record.fields.flatMap((entry) => {
        const f = asRecord(entry);
        if (!f || typeof f.key !== 'string' || !f.key.trim()) return [];
        return [
          {
            key: f.key,
            label: typeof f.label === 'string' && f.label.trim() ? f.label : f.key,
            type: typeof f.type === 'string' && f.type.trim() ? f.type : 'string',
            provenance: PROVENANCE.includes(f.provenance as ProgramModelProvenance)
              ? (f.provenance as ProgramModelProvenance)
              : 'inferred',
          },
        ];
      })
    : [];

  return {
    version: PROGRAM_MODEL_VERSION,
    archetype,
    personLabel: record.personLabel.trim(),
    confidentiality,
    fields,
    serviceTypes: stringList(record.serviceTypes, 100),
    sourceConnectors: stringList(record.sourceConnectors, 40),
    gaps: stringList(record.gaps, 40),
    confirmedAt: typeof record.confirmedAt === 'string' ? record.confirmedAt : '',
  };
}

/**
 * Sample distinct values per header from parsed rows, for the deriver's
 * service-vocabulary read. Hard caps keep the payload small and keep long free
 * text (the shape case notes take) out of the request entirely: a value longer
 * than `maxLen` is dropped, not truncated, because a truncated case note is
 * still a case note.
 */
export function extractSampleValues(
  headers: readonly string[],
  rows: ReadonlyArray<Record<string, unknown>>,
  caps: { maxRows?: number; maxDistinct?: number; maxLen?: number } = {},
): Record<string, string[]> {
  const { maxRows = 200, maxDistinct = 20, maxLen = 60 } = caps;
  const out: Record<string, string[]> = {};
  const seen = new Map<string, Set<string>>();
  for (const row of rows.slice(0, maxRows)) {
    for (const header of headers) {
      const raw = row[header];
      if (typeof raw !== 'string') continue;
      const value = raw.trim();
      if (!value || value.length > maxLen) continue;
      const set = seen.get(header) ?? new Set<string>();
      if (set.size >= maxDistinct) continue;
      set.add(value);
      seen.set(header, set);
    }
  }
  for (const [header, values] of seen) out[header] = [...values];
  return out;
}

/** The editable state the review form holds, seeded from a draft. */
export interface ProgramModelReviewState {
  archetype: ProgramModelArchetype;
  personLabel: string;
  confidentiality: ProgramModelConfidentiality;
  fields: ProgramModelField[];
  serviceTypes: string[];
  sourceConnectors: string[];
  gaps: string[];
  unclaimedHeaders: string[];
}

export function seedReviewState(draft: ProgramModelDraft): ProgramModelReviewState {
  return {
    archetype: draft.archetype.value,
    personLabel: draft.personLabel.value,
    // A draft can only carry open or restricted; sealed is a human choice made
    // in the review form, never a seed.
    confidentiality: draft.confidentiality.value,
    fields: draft.enrollmentFields.map(({ key, label, type, provenance }) => ({
      key,
      label,
      type,
      provenance,
    })),
    serviceTypes: [...draft.serviceTypes.value],
    sourceConnectors: [...draft.matchedConnectors],
    gaps: [...draft.gaps],
    unclaimedHeaders: [...draft.unclaimedHeaders],
  };
}

/** Build the descriptor a confirm writes. `confirmedAt` is the caller's now. */
export function buildProgramModelV1(
  state: ProgramModelReviewState,
  confirmedAt: string,
): ProgramModelV1 {
  return {
    version: PROGRAM_MODEL_VERSION,
    archetype: state.archetype,
    personLabel: state.personLabel.trim() || 'participant',
    confidentiality: state.confidentiality,
    fields: state.fields.filter((f) => f.key.trim()),
    serviceTypes: state.serviceTypes.map((s) => s.trim()).filter(Boolean),
    sourceConnectors: state.sourceConnectors,
    gaps: state.gaps,
    confirmedAt,
  };
}
