/**
 * @module features/artifacts/evidence/evidenceRecord
 *
 * The shape a resolved evidence row takes, and the pure mapping from a raw
 * database row onto it.
 *
 * Separate from the resolver so the mapping is testable without a database, and
 * separate from the verdict so the verdict never has to know which table a
 * value came from.
 */

import type { EvidenceDescriptor, EvidenceKind } from './evidenceRef';

/**
 * A reference the resolver was asked about.
 *
 * `unresolved` is a first-class outcome, never an omission from the map. A
 * caller must be able to tell "this ref points at nothing in your workspace"
 * apart from "I forgot to ask about it", because the first is a fact a reader
 * needs and the second is a bug.
 */
export type EvidenceRecord =
  | {
      status: 'resolved';
      ref: string;
      kind: EvidenceKind;
      id: string;
      /** Human label. Already suppressed if the row is anonymous. */
      label: string;
      /** The quotable value, raw as stored. */
      value: unknown;
      /** Unit of the value ("USD", "meals"), when the kind declares one. */
      unit: string | null;
      /** True when the real label was withheld (an anonymous donor). */
      labelSuppressed: boolean;
    }
  | {
      status: 'unresolved';
      ref: string;
      /** Why, so a UI can say something more useful than "missing". */
      reason: 'malformed' | 'not-found' | 'read-failed';
    };

function readString(row: Record<string, unknown>, column: string | undefined): string | null {
  if (!column) return null;
  const value = row[column];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Map one raw row onto a record.
 *
 * The label is suppressed BEFORE the record exists, so no caller can reach the
 * real value by accident. An anonymous gift quoted by name in a board report is
 * a breach of what the donor was promised, and the safest place to enforce that
 * is the one place every consumer goes through.
 */
export function toEvidenceRecord(
  descriptor: EvidenceDescriptor,
  ref: string,
  row: Record<string, unknown>,
): EvidenceRecord {
  const id = typeof row.id === 'string' ? row.id : '';
  const suppressed =
    descriptor.suppressLabelColumn !== undefined && row[descriptor.suppressLabelColumn] === true;
  const rawLabel = readString(row, descriptor.labelColumn);
  return {
    status: 'resolved',
    ref,
    kind: descriptor.kind,
    id,
    label: suppressed || !rawLabel ? descriptor.labelFallback : rawLabel,
    value: row[descriptor.valueColumn] ?? null,
    unit: readString(row, descriptor.unitColumn),
    labelSuppressed: suppressed,
  };
}

/** An unresolved record, so callers never have to construct one inline. */
export function unresolvedRecord(
  ref: string,
  reason: 'malformed' | 'not-found' | 'read-failed',
): EvidenceRecord {
  return { status: 'unresolved', ref, reason };
}
