/**
 * Every descriptor column must exist on its table.
 *
 * WHY THIS TEST IS LOAD-BEARING RATHER THAN BELT-AND-BRACES.
 *
 * Two safety nets that normally catch a bad column reference are BOTH blind to
 * this resolver, and that was verified rather than assumed:
 *
 *  1. `npm run schema:refs` derives zero references from this cell. The scanner
 *     only recognises a table or column name written as a string literal at the
 *     call site; the resolver builds both from `EVIDENCE_DESCRIPTORS` at
 *     runtime, so the schema-attestation gate sees no database surface here at
 *     all and would pass an empty attestation.
 *
 *     (Stated without an example on purpose. An earlier draft spelled the
 *     call-site pattern out here and the scanner promptly derived a reference to
 *     a table named `literal` from this very comment, which is a neat proof of
 *     the point and a broken gate at the same time.)
 *  2. supabase-js cannot type a COMPUTED select string, so the rows come back
 *     widened and `tsc` cannot catch a column that does not exist either.
 *
 * With both blind, a renamed or dropped column would surface only as every
 * citation of that kind silently resolving `read-failed` in production, which
 * reads like an outage rather than like a schema change.
 *
 * So the check moves here, against the GENERATED types, which are regenerated
 * from the live database. Text parsing rather than type-level assertion because
 * the descriptor table is runtime data; a type-level check cannot iterate it.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { descriptorColumns, EVIDENCE_DESCRIPTORS, EVIDENCE_KINDS } from './evidenceRef';

const TYPES = readFileSync(resolve(__dirname, '../../../types/supabase.ts'), 'utf8');

/** The `Row: { ... }` block for one table in the generated types. */
function rowBlock(table: string): string {
  const tableAt = TYPES.indexOf(`      ${table}: {`);
  if (tableAt === -1) throw new Error(`table ${table} is absent from src/types/supabase.ts`);
  const rowAt = TYPES.indexOf('Row: {', tableAt);
  const end = TYPES.indexOf('\n        }', rowAt);
  if (rowAt === -1 || end === -1) throw new Error(`could not read Row block for ${table}`);
  return TYPES.slice(rowAt, end);
}

describe('evidence descriptors match the generated schema', () => {
  it('reads a non-empty types file (so the assertions below cannot pass vacuously)', () => {
    expect(TYPES.length).toBeGreaterThan(1000);
  });

  it.each([...EVIDENCE_KINDS])('%s: table exists and every selected column is real', (kind) => {
    const descriptor = EVIDENCE_DESCRIPTORS[kind];
    const block = rowBlock(descriptor.table);
    for (const column of descriptorColumns(descriptor)) {
      expect(block, `${descriptor.table}.${column}`).toMatch(
        new RegExp(`^\\s+${column}\\??:`, 'm'),
      );
    }
  });

  it('every table carries nonprofit_id, which is how the resolver scopes tenancy', () => {
    // The resolver filters every query by nonprofit_id. A kind whose table has
    // no such column would silently resolve across the whole platform.
    for (const kind of EVIDENCE_KINDS) {
      const block = rowBlock(EVIDENCE_DESCRIPTORS[kind].table);
      expect(block, `${EVIDENCE_DESCRIPTORS[kind].table}.nonprofit_id`).toMatch(
        /^\s+nonprofit_id\??:/m,
      );
    }
  });

  it('every suppressLabelColumn is real, or anonymity would silently not apply', () => {
    for (const kind of EVIDENCE_KINDS) {
      const descriptor = EVIDENCE_DESCRIPTORS[kind];
      if (!descriptor.suppressLabelColumn) continue;
      expect(rowBlock(descriptor.table)).toMatch(
        new RegExp(`^\\s+${descriptor.suppressLabelColumn}\\??:`, 'm'),
      );
    }
  });
});
