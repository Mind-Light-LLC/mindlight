import type { ProgramSurfaceModuleV1 } from '@/lib/programSurfaceV1';

/**
 * The field spec behind a records-bearing tool.
 *
 * Field sites was 32 lines that hardcoded the string "No field sites yet", so it
 * could never have a field site. Volunteer shifts was 19 lines that printed a
 * cadence word. Both were display-only placards, and writing a third bespoke
 * module for the next tool type would have produced a third placard.
 *
 * So the shape a tool captures is DATA, held in `module.config.fields`, and one
 * renderer walks it. A new tool type is a new default spec here, not a new
 * component, which is also how the long tail opens without minting module types
 * the parser then has to learn.
 *
 * `inventory_catalog` deliberately does NOT resolve through this: it carries
 * direction and on-hand arithmetic that a flat field list cannot express, plus
 * the field-channel SMS router targets it by type. Migrating it is its own cell.
 */

export type RecordFieldType = 'text' | 'number' | 'date';

export interface RecordFieldSpec {
  /** Key inside the record's `data` payload. */
  key: string;
  label: string;
  type: RecordFieldType;
  /** Blocks submit when empty. Exactly one field per spec should carry this. */
  required?: boolean;
  placeholder?: string;
}

export interface RecordsSpec {
  fields: RecordFieldSpec[];
  /** Verb on the add button, e.g. "Add site". */
  addLabel: string;
  /** Shown when the tool has no rows. Names what to do, never just "empty". */
  emptyLabel: string;
  /**
   * The field a rollup counts distinctly for this tool, if any. Field sites
   * answers "how many sites", which is distinct names, not row count.
   */
  distinctKey?: string;
  /** The numeric field a rollup sums, if any. */
  sumKey?: string;
}

const FIELD_SITES: RecordsSpec = {
  fields: [
    { key: 'name', label: 'Site', type: 'text', required: true, placeholder: 'Truck stop A' },
    { key: 'area', label: 'Neighborhood', type: 'text', placeholder: 'Eastside' },
    { key: 'visits', label: 'Visits', type: 'number' },
    { key: 'last_visit', label: 'Last visit', type: 'date' },
  ],
  addLabel: 'Add site',
  emptyLabel: 'No sites yet. Add the first place this program serves.',
  distinctKey: 'name',
  sumKey: 'visits',
};

const VOLUNTEER_SHIFTS: RecordsSpec = {
  fields: [
    { key: 'role', label: 'Role', type: 'text', required: true, placeholder: 'Route driver' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'volunteers', label: 'Volunteers', type: 'number' },
    { key: 'hours', label: 'Hours', type: 'number' },
  ],
  addLabel: 'Add shift',
  emptyLabel: 'No shifts yet. Add the first one your team is covering.',
  sumKey: 'hours',
};

const SPEC_BY_TYPE: Record<string, RecordsSpec> = {
  field_sites: FIELD_SITES,
  volunteer_shifts: VOLUNTEER_SHIFTS,
};

const FIELD_TYPES: RecordFieldType[] = ['text', 'number', 'date'];

function asFieldSpec(raw: unknown): RecordFieldSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const key = typeof r.key === 'string' ? r.key.trim() : '';
  if (!key) return null;
  const type = FIELD_TYPES.find((t) => t === r.type) ?? 'text';
  return {
    key,
    label: typeof r.label === 'string' && r.label.trim() ? r.label.trim() : key,
    type,
    required: r.required === true,
    placeholder: typeof r.placeholder === 'string' ? r.placeholder : undefined,
  };
}

/**
 * Resolve the spec for a module: `config.fields` when the surface carries one,
 * otherwise the default for its type. Returns null for a type that is not
 * records-bearing, which is how the registry keeps rendering quick links and the
 * inventory catalog through their own components.
 */
export function resolveRecordsSpec(module: ProgramSurfaceModuleV1): RecordsSpec | null {
  const base = SPEC_BY_TYPE[module.type];
  if (!base) return null;
  const raw = (module.config as Record<string, unknown>).fields;
  if (!Array.isArray(raw)) return base;
  const fields = raw.map(asFieldSpec).filter((f): f is RecordFieldSpec => f !== null);
  return fields.length > 0 ? { ...base, fields } : base;
}

/** True when this module type stores rows through the shared records primitive. */
export function isRecordsBearingType(type: string): boolean {
  return type in SPEC_BY_TYPE || type === 'inventory_catalog';
}

/** Read one field off a record payload as display text. Never throws. */
export function fieldText(data: Record<string, unknown>, field: RecordFieldSpec): string {
  const value = data[field.key];
  if (value === null || value === undefined || value === '') return '';
  if (field.type === 'number') {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString() : '';
  }
  return String(value);
}
