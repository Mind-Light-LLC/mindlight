/**
 * The "from -> to" change set a staged edit carries on its approval card.
 *
 * A staged edit to an existing record projects onto a normal `form` card whose
 * `data.change` holds a `PhilChangeSet`:
 *
 *   data.change = {
 *     rows: [{ label, from, to }],   from is null when the current value is unknown
 *     unchanged?: string,            one line naming what stays the same
 *     currentUnreadable?: true,      the stage-time read failed; say so in words
 *   }
 *
 * Carried on `card.data` (already an open record on the mirrored envelope type)
 * so neither runtime's `PhilV3Card` shape changes. The "from" values come ONLY
 * from the stage-time read stored under `__from` (see
 * `world-model/registry/staleCheck.ts`); a "from" is never invented. When the
 * read failed or is missing, every row's `from` is null and `currentUnreadable`
 * is set.
 *
 * Each edit tool declares its `change` spec (edited arg keys, plain labels,
 * wording, and where the current value lives) in its area file under
 * `lam/tools/`. Only tools with a spec get a change set. Pure. No I/O, no
 * `any`, no em dashes.
 */

import { CARD_CAPS } from '../philV3/cards.io.ts';
import { getToolDecl, type PhilToolChange } from './tools/mod.ts';
import {
  CHANGE_FROM_KEY,
  readStagedFrom,
  type ChangeScalar,
} from '../world-model/registry/staleCheck.ts';

export { CHANGE_FROM_KEY };

/** One row of the change card. */
export interface PhilChangeRow {
  label: string;
  /** The current value in words, or null when it could not be read. */
  from: string | null;
  /** The proposed value in words. */
  to: string;
}

/** The change set carried on `card.data.change`. */
export interface PhilChangeSet {
  rows: PhilChangeRow[];
  unchanged?: string;
  currentUnreadable?: true;
}

/** Bounds for a change set, inside the card's own caps. */
export const CHANGE_CAPS = {
  maxRows: CARD_CAPS.maxFields,
  labelMax: CARD_CAPS.labelMax,
  valueMax: 200,
  unchangedMax: 160,
} as const;

/** True when this capability stages an edit that carries a change set. */
export function hasChangeSpec(capabilityName: string): boolean {
  return changeSpec(capabilityName) !== undefined;
}

function changeSpec(capabilityName: string): PhilToolChange | undefined {
  return getToolDecl(capabilityName)?.change;
}

/** The arg keys a change spec renders as rows (hidden from the editable fields). */
export function changeFieldKeys(capabilityName: string): readonly string[] {
  return changeSpec(capabilityName)?.fields.map((f) => f.key) ?? [];
}

function bound(text: string, max: number): string {
  const trimmed = text.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function asScalar(value: unknown): ChangeScalar | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return undefined;
}

/**
 * Build the change set for a staged edit, or null when the capability has no
 * change spec or the args propose no value for any of its fields. Pure.
 */
export function buildChangeSet(
  capabilityName: string,
  args: Record<string, unknown>,
): PhilChangeSet | null {
  const spec = changeSpec(capabilityName);
  if (!spec) return null;
  const from = readStagedFrom(args);
  const known = from?.read === 'ok' ? from.values : null;
  const rows: PhilChangeRow[] = [];
  let missingFrom = false;
  for (const field of spec.fields) {
    const next = asScalar(args[field.key]);
    if (next === undefined) continue;
    const current = known && field.key in known ? known[field.key] : undefined;
    if (current === undefined) missingFrom = true;
    rows.push({
      label: bound(field.label, CHANGE_CAPS.labelMax),
      from: current === undefined ? null : bound(field.format(current), CHANGE_CAPS.valueMax),
      to: bound(field.format(next), CHANGE_CAPS.valueMax),
    });
    if (rows.length >= CHANGE_CAPS.maxRows) break;
  }
  if (rows.length === 0) return null;
  const sameAsNow = !missingFrom && rows.every((row) => row.from === row.to);
  const unchanged = sameAsNow
    ? 'This already matches the current value, so approving changes nothing.'
    : spec.unchanged;
  return {
    rows,
    unchanged: bound(unchanged, CHANGE_CAPS.unchangedMax),
    ...(missingFrom ? { currentUnreadable: true as const } : {}),
  };
}

// WAVE4-COMPAT: remove in W4-C1
export type PhilV3ChangeRow = PhilChangeRow;
export type PhilV3ChangeSet = PhilChangeSet;
