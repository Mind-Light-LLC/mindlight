import api from '@api/client';

/**
 * Confidential notes on a program surface (`program_surface_notes`).
 *
 * Readable by the author, org leadership, and the attached record's owner.
 * That rule lives in the table's SELECT policy and nowhere else; this module
 * never filters by role. Nothing server-side reads the table, and
 * `programSurfaceNotes.test.ts` fails the build if something starts to, so
 * "not read by Phil" stays true by construction.
 *
 * Reads and writes run as the signed-in user under RLS. The table is newer
 * than `src/types/supabase.ts`, so the row is mirrored by hand and the loosely
 * typed client helpers carry it. Append-only: a correction is a new note and a
 * removal sets `deleted_at`; there is no hard delete and no grant for one.
 */

const TABLE = 'program_surface_notes';
const COLUMNS =
  'id, nonprofit_id, program_id, module_id, record_id, body, created_by, created_at, updated_at, deleted_at';
export const PROGRAM_SURFACE_NOTE_MAX_CHARS = 4000;

export interface ProgramSurfaceNote {
  id: string;
  nonprofit_id: string;
  program_id: string;
  module_id: string;
  record_id: string | null;
  body: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface CreateProgramSurfaceNoteInput {
  nonprofit_id: string;
  program_id: string;
  module_id: string;
  record_id: string | null;
  body: string;
}

export type ProgramSurfaceNotesResult = {
  data: ProgramSurfaceNote[];
  error: { message: string } | null;
};

export type ProgramSurfaceNoteResult = {
  data: ProgramSurfaceNote | null;
  error: { message: string } | null;
};

function readString(raw: Record<string, unknown>, key: string): string {
  return typeof raw[key] === 'string' ? (raw[key] as string) : '';
}

function readNullable(raw: Record<string, unknown>, key: string): string | null {
  return typeof raw[key] === 'string' ? (raw[key] as string) : null;
}

/** One row off the wire, or null when it is not a note. Never throws. */
export function normalizeNoteRow(raw: unknown): ProgramSurfaceNote | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = readString(r, 'id');
  const body = readString(r, 'body');
  if (!id || !body) return null;
  return {
    id,
    nonprofit_id: readString(r, 'nonprofit_id'),
    program_id: readString(r, 'program_id'),
    module_id: readString(r, 'module_id'),
    record_id: readNullable(r, 'record_id'),
    body,
    created_by: readNullable(r, 'created_by'),
    created_at: readString(r, 'created_at'),
    updated_at: readString(r, 'updated_at'),
    deleted_at: readNullable(r, 'deleted_at'),
  };
}

function asError(error: unknown): { message: string } | null {
  if (!error) return null;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return { message };
  }
  return { message: 'The request failed.' };
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

/** The notes the caller may see for one module, newest first. */
export async function listNotesForModule(
  programId: string,
  moduleId: string,
): Promise<ProgramSurfaceNotesResult> {
  if (!programId || !moduleId) return { data: [], error: null };
  const res = await api.query(TABLE, (q) =>
    q
      .select(COLUMNS)
      .eq('program_id', programId)
      .eq('module_id', moduleId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(200),
  );
  const rows = Array.isArray(res.data) ? res.data : [];
  return {
    data: rows.map(normalizeNoteRow).filter((n): n is ProgramSurfaceNote => n !== null),
    error: asError(res.error),
  };
}

/** Write one note as the signed-in user. Refuses an empty or oversized body. */
export async function createNote(
  input: CreateProgramSurfaceNoteInput,
): Promise<ProgramSurfaceNoteResult> {
  const body = input.body.trim();
  if (!body) return { data: null, error: { message: 'Write something first.' } };
  if (body.length > PROGRAM_SURFACE_NOTE_MAX_CHARS) {
    return { data: null, error: { message: 'A note is at most 4,000 characters.' } };
  }
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  const res = await api.create(TABLE, {
    nonprofit_id: input.nonprofit_id,
    program_id: input.program_id,
    module_id: input.module_id,
    record_id: input.record_id,
    body,
    created_by: userId,
  });
  return { data: normalizeNoteRow(res.data), error: asError(res.error) };
}

/** Soft-delete one note. The policy limits this to the author or a leader. */
export async function retireNote(id: string): Promise<{ error: { message: string } | null }> {
  if (!id) return { error: { message: 'Missing note id' } };
  const userId = await currentUserId();
  if (!userId) return { error: { message: 'Not signed in' } };
  const res = await api.update(TABLE, id, { deleted_at: new Date().toISOString() });
  return { error: asError(res.error) };
}
