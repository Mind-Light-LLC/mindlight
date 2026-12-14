import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { normalizeNoteRow } from './programSurfaceNotes';

describe('normalizeNoteRow', () => {
  it('reads a full row and nulls the optional columns', () => {
    const note = normalizeNoteRow({
      id: 'n1',
      nonprofit_id: 'org',
      program_id: 'p1',
      module_id: 'm1',
      record_id: null,
      body: 'Follow-up call made.',
      created_by: 'u1',
      created_at: '2026-10-06T12:00:00.000Z',
      updated_at: '2026-10-06T12:00:00.000Z',
      deleted_at: null,
    });
    expect(note?.record_id).toBeNull();
    expect(note?.body).toBe('Follow-up call made.');
  });

  it('refuses anything that is not a note', () => {
    expect(normalizeNoteRow(null)).toBeNull();
    expect(normalizeNoteRow([])).toBeNull();
    expect(normalizeNoteRow({ id: 'n1' })).toBeNull();
    expect(normalizeNoteRow({ body: 'no id' })).toBeNull();
  });
});

/**
 * The confidentiality claim, pinned. "Not read by Phil" is true only while no
 * server-side code names the table: Edge functions run on the service role,
 * which bypasses RLS. Prose cannot fail a build; this can.
 */
describe('nothing server-side reads program_surface_notes', () => {
  const root = process.cwd();
  const TABLE = 'program_surface_notes';

  function walk(dir: string, out: string[]): string[] {
    for (const entry of readdirSync(dir)) {
      if (entry === 'node_modules' || entry.startsWith('.')) continue;
      const full = path.join(dir, entry);
      const stat = statSync(full);
      if (stat.isDirectory()) walk(full, out);
      else if (/\.(ts|js|mjs|json|sql|md)$/.test(entry)) out.push(full);
    }
    return out;
  }

  it('no Edge function, shared module or export plan names the table', () => {
    const functionsDir = path.join(root, 'supabase', 'functions');
    const offenders = walk(functionsDir, [])
      .filter((file) => readFileSync(file, 'utf8').includes(TABLE))
      .map((file) => path.relative(root, file));
    expect(offenders).toEqual([]);
  });
});
