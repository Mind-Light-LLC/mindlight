/**
 * How far along a draft is, as a fraction, for the sheet's progress rail.
 *
 * PURE TS: no React, no @api, no browser globals.
 *
 * A field counts as answered when it carries something a person actually typed
 * or picked. Empty strings, nulls and empty arrays are not answers, and neither
 * is `false` — an unchecked box is a default nobody touched, and counting it
 * would show a sheet as a third done before it was opened.
 *
 * Required fields are weighted so the rail cannot read as nearly complete while
 * the one thing that blocks the save is still blank.
 */

export interface CompletionField {
  value: unknown;
  /** Required fields count double, so the rail tracks what actually gates the save. */
  required?: boolean;
}

/** True when a value is something somebody supplied. */
export function isAnswered(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'object') return Object.keys(value as object).length > 0;
  return true;
}

/**
 * The fraction of a draft that has been answered, in `0..1`. An empty field
 * list is complete rather than divided by zero: a record type that declares no
 * progress fields is not "0% done", it simply has no rail to draw.
 */
export function draftCompletion(fields: CompletionField[]): number {
  if (fields.length === 0) return 1;
  let earned = 0;
  let possible = 0;
  for (const field of fields) {
    const weight = field.required ? 2 : 1;
    possible += weight;
    if (isAnswered(field.value)) earned += weight;
  }
  return possible === 0 ? 1 : earned / possible;
}
