/**
 * `program_update`: edit one program's plain fields (the fields the program
 * edit sheet saves), after a person approves the from -> to card.
 *
 * Every program write goes through `programsApi.update`, the same
 * authenticated manage-programs door the program page uses. That door
 * re-checks workspace membership server-side and only accepts its
 * `PROGRAM_UPDATE_COLUMNS`, scoped to `nonprofit_id`. Before it,
 * `writeProgram` reads the program scoped to the caller's org and refuses a
 * stale approval. Status has its own tool (`programStatus.ts`).
 * No `any`, no em dashes.
 */

import { programsApi } from '../../../programs';
import type {
  AssistantActionHandler,
  AssistantActionPayload,
  AssistantActionResult,
} from '../../../assistantActionsTypes';
import {
  APPROVAL_REQUIRED,
  errorText,
  fail,
  isApproved,
  isoDate,
  sameValue,
  staleRefusal,
  text,
} from './shared';

/** Each editable arg key and its `nonprofit_programs` column (verified live 2026-11-25). */
export const PROGRAM_EDIT_COLUMNS: Readonly<Record<string, string>> = {
  name: 'name',
  description: 'description',
  category: 'category',
  location: 'location',
  frequency: 'frequency',
  start_date: 'start_date',
  public_blurb: 'public_blurb',
};

const NULLABLE_TEXT = ['description', 'category', 'location', 'frequency', 'public_blurb'];

export type ProgramPatch = Record<string, string | null>;
type ProgramRow = Record<string, unknown>;

/** Validate and collect the fields this edit sets. A string is a refusal. */
export function buildProgramPatch(payload: AssistantActionPayload): ProgramPatch | string {
  const patch: ProgramPatch = {};
  for (const key of Object.keys(PROGRAM_EDIT_COLUMNS)) {
    if (!(key in payload) || payload[key] === undefined) continue;
    const value = payload[key];
    if (key === 'name') {
      if (typeof value !== 'string' || !value.trim()) return 'The program name cannot be blank.';
      patch.name = value.trim();
    } else if (key === 'start_date') {
      if (value === null || value === '') {
        patch.start_date = null;
        continue;
      }
      const date = isoDate(value, 'start date');
      if (typeof date !== 'string') return date.refusal;
      patch.start_date = date;
    } else if (NULLABLE_TEXT.includes(key)) {
      if (value !== null && typeof value !== 'string') {
        return `The ${key.replace(/_/g, ' ')} must be text.`;
      }
      const trimmed = typeof value === 'string' ? value.trim() : '';
      patch[key] = trimmed ? trimmed : null;
    }
  }
  return Object.keys(patch).length > 0 ? patch : 'Nothing to change: no new value was given.';
}

async function readProgram(programId: string, nonprofitId: string): Promise<ProgramRow | null> {
  const listed = await programsApi.list(nonprofitId);
  if (listed.error) return null;
  const data = listed.data as { programs?: unknown } | null;
  const rows = Array.isArray(data?.programs) ? (data.programs as ProgramRow[]) : [];
  return rows.find((row) => String(row.id ?? '') === programId) ?? null;
}

/**
 * The one approved program write: read the caller's own program, refuse a
 * stale `__from` against `columns`, write the patch, and confirm it landed.
 * Returns the saved row on success, or the refusal.
 */
export async function writeProgram(
  payload: AssistantActionPayload,
  nonprofitId: string,
  patch: ProgramPatch,
  columns: Readonly<Record<string, string>>,
): Promise<{ saved: ProgramRow } | AssistantActionResult> {
  const programId = text(payload, 'program_id');
  if (!programId) return fail('Which program? A program id is required.');
  const row = await readProgram(programId, nonprofitId);
  if (!row) return fail('That program was not found in this workspace. Nothing changed.');
  const stale = staleRefusal(payload, row, columns);
  if (stale) return fail(stale);

  const result = await programsApi.update(nonprofitId, programId, patch);
  if (result.error) {
    const reason = errorText(result.error, 'the save was refused');
    return fail(`Could not update the program: ${reason}. Nothing changed.`);
  }
  const saved = (result.data as { program?: ProgramRow } | null)?.program ?? null;
  if (!saved || !Object.entries(patch).every(([key, value]) => sameValue(value, saved[key]))) {
    return fail('The program did not take the change. Check it on the Programs page.');
  }
  return { saved };
}

export function programName(row: ProgramRow): string {
  return typeof row.name === 'string' && row.name ? row.name : 'Program';
}

export const updateProgram: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!isApproved(payload)) return fail(APPROVAL_REQUIRED);
  const patch = buildProgramPatch(payload);
  if (typeof patch === 'string') return fail(patch);
  const written = await writeProgram(payload, nonprofitId, patch, PROGRAM_EDIT_COLUMNS);
  if (!('saved' in written)) return written;
  const fields = Object.keys(patch).join(', ').replace(/_/g, ' ');
  return {
    success: true,
    data: written.saved,
    message: `**${programName(written.saved)}** updated: ${fields}.`,
  };
};
