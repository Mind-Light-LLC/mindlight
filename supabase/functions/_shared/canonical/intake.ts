import { fieldsOf, requiredFields, type CanonicalObjectName } from './objects.ts';
import {
  matchHeader,
  normalizeHeader,
  selectProfile,
  type ConnectorProfile,
  type FieldMapping,
  type ObjectMapping,
} from './profile.ts';
import { applyTransforms, type CellValue } from './transform.ts';

/**
 * The universal intake: any tabular export becomes canonical records, plus an
 * explicit account of everything that did not fit.
 *
 * Two phases on purpose, and the split is the product.
 *
 * `planIntake` reads only the HEADERS and returns what it intends to do. That
 * plan is what a person confirms. Every other import tool in this sector either
 * asks the user to hand-map thirty columns before showing them anything, or maps
 * silently and shows a success count. The first is why imports get abandoned;
 * the second is why nobody trusts the numbers afterwards.
 *
 * `runIntake` then applies a confirmed plan to the rows. It cannot map anything
 * the plan did not describe, so what the person approved is exactly what runs.
 */

export type SourceRow = Record<string, unknown>;

export interface PlannedField {
  canonicalField: string;
  /** Source header, or null when filled from a default. */
  sourceHeader: string | null;
  /** Where the mapping came from. `inferred` is a guess and is labelled so. */
  origin: 'profile' | 'inferred' | 'default';
  tier: 'required' | 'core' | 'extended';
}

export interface PlannedObject {
  object: CanonicalObjectName;
  fields: PlannedField[];
  /** Required canonical fields nothing fills. Blocks this object. */
  missingRequired: string[];
  /** True when the object can actually be built from this file. */
  usable: boolean;
}

export interface IntakePlan {
  /** Profile that claimed the file, or null when running on inference alone. */
  profile: { connector: string; exportName: string } | null;
  objects: PlannedObject[];
  /** Headers no object mapped. Preserved per row, never dropped. */
  unmappedHeaders: string[];
  /** Plain-language limits, from the profile. Shown before confirming. */
  knownGaps: string[];
}

export interface CanonicalRecord {
  object: CanonicalObjectName;
  external_id: string;
  source: string;
  values: Record<string, CellValue>;
  /** Columns this record could not place, verbatim, keyed by original header. */
  unmapped: Record<string, unknown>;
}

export interface IntakeResult {
  records: CanonicalRecord[];
  /** Rows skipped because a required field was empty, with the reason. */
  rejected: Array<{ rowIndex: number; object: CanonicalObjectName; reason: string }>;
  counts: Record<string, number>;
}

/**
 * Header-name inference, for files no profile claims.
 *
 * Intentionally narrow: only fields whose name is unambiguous across the whole
 * sector. "Email" means email everywhere. "Amount" and "Value" and "Units" do
 * NOT get entries here, because their meaning flips between an auction export
 * and a pantry export, and a wrong guess on a money column is invisible after
 * the fact. Those want a profile, which is what `knownGaps` tells the user.
 */
const INFERENCE: ReadonlyArray<{ field: string; patterns: RegExp[] }> = [
  { field: 'email', patterns: [/^e?mail(address)?$/] },
  { field: 'first_name', patterns: [/^(first|given)name$/] },
  { field: 'last_name', patterns: [/^(last|sur|family)name$/] },
  { field: 'full_name', patterns: [/^(full)?name$/, /^donorname$/, /^contactname$/] },
  { field: 'phone', patterns: [/^(phone|mobile|cell|telephone)(number)?$/] },
  { field: 'address_city', patterns: [/^city$/] },
  { field: 'address_state', patterns: [/^(state|province)$/] },
  { field: 'address_postal', patterns: [/^(zip|postal)(code)?$/] },
];

function planField(
  mapping: FieldMapping,
  headers: readonly string[],
  tier: PlannedField['tier'],
): PlannedField | null {
  const sourceHeader = matchHeader(mapping.from, headers);
  if (sourceHeader) {
    return { canonicalField: mapping.to, sourceHeader, origin: 'profile', tier };
  }
  if (mapping.default !== undefined) {
    return { canonicalField: mapping.to, sourceHeader: null, origin: 'default', tier };
  }
  return null;
}

function planObject(objectMapping: ObjectMapping, headers: readonly string[]): PlannedObject {
  const spec = fieldsOf(objectMapping.object);
  const tierOf = (name: string): PlannedField['tier'] =>
    (spec.find((f) => f.name === name)?.tier ?? 'extended') as PlannedField['tier'];

  const fields = objectMapping.fields
    .map((m) => planField(m, headers, tierOf(m.to)))
    .filter((f): f is PlannedField => f !== null);

  const filled = new Set(fields.map((f) => f.canonicalField));
  const missingRequired = requiredFields(objectMapping.object).filter(
    (name) => name !== 'source' && name !== 'external_id' && !filled.has(name),
  );

  return {
    object: objectMapping.object,
    fields,
    missingRequired,
    usable: missingRequired.length === 0,
  };
}

/** Infer a `person` object from bare column names, for unclaimed files. */
function inferPersonObject(headers: readonly string[]): PlannedObject {
  const fields: PlannedField[] = [];
  for (const header of headers) {
    const key = normalizeHeader(header);
    const hit = INFERENCE.find((i) => i.patterns.some((p) => p.test(key)));
    if (hit && !fields.some((f) => f.canonicalField === hit.field)) {
      fields.push({
        canonicalField: hit.field,
        sourceHeader: header,
        origin: 'inferred',
        tier: 'core',
      });
    }
  }
  return { object: 'person', fields, missingRequired: [], usable: fields.length > 0 };
}

export function planIntake(
  headers: readonly string[],
  profiles: readonly ConnectorProfile[],
): IntakePlan {
  const profile = selectProfile(profiles, headers);

  // An inference pass that recognised nothing yields NO objects rather than an
  // unusable `person`. The phantom object was worse than an empty plan: it
  // reported `usable: false` with an empty `missingRequired`, so the honest
  // answer ("we could not read this file") arrived as a malformed complaint
  // about a person nobody asked for.
  const inferred = profile ? null : inferPersonObject(headers);
  const objects = profile
    ? profile.objects.map((o) => planObject(o, headers))
    : inferred && inferred.fields.length > 0
      ? [inferred]
      : [];

  const used = new Set(
    objects.flatMap((o) =>
      o.fields.map((f) => (f.sourceHeader ? normalizeHeader(f.sourceHeader) : '')),
    ),
  );

  // The id column is consumed too, even though no field mapping names it.
  // Without this the export's own id ("Bidder Number") reads as unmapped and is
  // then copied verbatim into the residue of every record built from the row,
  // which is both wrong and the most confusing possible thing to show someone
  // reviewing what we could not place.
  for (const mapping of profile?.objects ?? []) {
    if (!mapping.externalIdFrom) continue;
    const idHeader = matchHeader(mapping.externalIdFrom, headers);
    if (idHeader) used.add(normalizeHeader(idHeader));
  }

  return {
    profile: profile ? { connector: profile.connector, exportName: profile.exportName } : null,
    objects,
    unmappedHeaders: headers.filter((h) => !used.has(normalizeHeader(h))),
    knownGaps: profile?.knownGaps ? [...profile.knownGaps] : [],
  };
}

/**
 * Stable id for a source that gives us none.
 *
 * FNV-1a over the mapped values, so re-importing the same unchanged file
 * produces the same ids and updates rather than duplicates. It does NOT survive
 * a correction: fix a typo in a name and that row becomes a new record. That is
 * the honest limit of an export with no id column, and the profile's
 * `externalIdFrom` is how a connector avoids it.
 */
function synthesizeId(object: string, values: Record<string, CellValue>): string {
  const material = `${object}|${Object.entries(values)
    .filter(([, v]) => v !== null)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${String(v)}`)
    .join('|')}`;

  let hash = 0x811c9dc5;
  for (let i = 0; i < material.length; i += 1) {
    hash ^= material.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `syn_${hash.toString(16).padStart(8, '0')}`;
}

export function runIntake(
  rows: readonly SourceRow[],
  plan: IntakePlan,
  profile: ConnectorProfile | null,
  source: string,
): IntakeResult {
  const records: CanonicalRecord[] = [];
  const rejected: IntakeResult['rejected'] = [];
  const counts: Record<string, number> = {};

  const mappingFor = (object: CanonicalObjectName) =>
    profile?.objects.find((o) => o.object === object) ?? null;

  rows.forEach((row, rowIndex) => {
    for (const planned of plan.objects) {
      if (!planned.usable) continue;

      const objectMapping = mappingFor(planned.object);
      const values: Record<string, CellValue> = {};

      for (const field of planned.fields) {
        const mapping = objectMapping?.fields.find((m) => m.to === field.canonicalField);
        if (field.origin === 'default') {
          values[field.canonicalField] = (mapping?.default ?? null) as CellValue;
          continue;
        }
        const raw = field.sourceHeader === null ? null : row[field.sourceHeader];
        values[field.canonicalField] = applyTransforms(raw, mapping?.transforms);
      }

      const missing = requiredFields(planned.object).filter(
        (name) =>
          name !== 'source' &&
          name !== 'external_id' &&
          (values[name] === null || values[name] === undefined),
      );
      if (missing.length > 0) {
        rejected.push({
          rowIndex,
          object: planned.object,
          reason: `empty required field: ${missing.join(', ')}`,
        });
        continue;
      }

      const idHeader = objectMapping?.externalIdFrom
        ? matchHeader(objectMapping.externalIdFrom, Object.keys(row))
        : null;
      const rawId = idHeader ? row[idHeader] : null;
      const external_id =
        rawId === null || rawId === undefined || String(rawId).trim() === ''
          ? synthesizeId(planned.object, values)
          : String(rawId).trim();

      const unmapped: Record<string, unknown> = {};
      for (const header of plan.unmappedHeaders) {
        const cell = row[header];
        if (cell !== undefined && cell !== null && String(cell).trim() !== '') {
          unmapped[header] = cell;
        }
      }

      records.push({ object: planned.object, external_id, source, values, unmapped });
      counts[planned.object] = (counts[planned.object] ?? 0) + 1;
    }
  });

  return { records, rejected, counts };
}
