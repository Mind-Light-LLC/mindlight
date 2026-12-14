import { api } from '../client';

/**
 * Resumes on file, read as workspace files rather than as their own entity.
 *
 * A resume IS a workspace file. `workspace_files.source_system` records which
 * door a file came through and `source_record_id` records the row it belongs to,
 * so a resume is `source_system = 'resume'` with `source_record_id` set to the
 * `nonprofit_team.id` of its owner. That is what those two columns are for, and
 * a separate `resumes` table would duplicate the storage path, the RLS, and the
 * upload contract for no additional truth.
 *
 * Verified against prod 2026-08-04: `workspace_files` carries `source_system`
 * and `source_record_id`, and its ONLY check constraint is on `discipline`
 * (development | donors | events | finances | programs), so `source_system`
 * accepts 'resume' with no migration.
 *
 * Read-only. Writing goes through `uploadWorkspaceFile`, which owns the storage
 * upload and the row insert together; a second write path here could store a
 * file and lose its row.
 */

/** Marks a workspace file as somebody's resume. */
export const RESUME_SOURCE_SYSTEM = 'resume';

export interface ResumeFileRow {
  id: string;
  title: string | null;
  public_url: string | null;
  source_record_id: string | null;
  created_at: string | null;
}

export interface ResumeListResult {
  data: ResumeFileRow[];
  error: { message: string } | null;
}

interface ResumesClient {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (
        column: string,
        value: string,
      ) => {
        eq: (
          column: string,
          value: string,
        ) => {
          is: (
            column: string,
            value: null,
          ) => {
            order: (
              column: string,
              options: { ascending: boolean },
            ) => Promise<{ data: unknown; error: { message: string } | null }>;
          };
        };
      };
    };
  };
}

const COLUMNS = 'id, title, public_url, source_record_id, created_at';

function asRows(value: unknown): ResumeFileRow[] {
  if (!Array.isArray(value)) return [];
  const out: ResumeFileRow[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== 'string') continue;
    out.push({
      id: row.id,
      title: typeof row.title === 'string' ? row.title : null,
      public_url: typeof row.public_url === 'string' ? row.public_url : null,
      source_record_id: typeof row.source_record_id === 'string' ? row.source_record_id : null,
      created_at: typeof row.created_at === 'string' ? row.created_at : null,
    });
  }
  return out;
}

/**
 * Every resume on file for an org, newest first.
 *
 * Soft-deleted rows are excluded: a removed resume must read as absent, not as
 * attached, or the personnel section will tell a writer a document is ready when
 * it is in the bin.
 */
export async function listGrantResumes(nonprofitId: string): Promise<ResumeListResult> {
  if (!nonprofitId) return { data: [], error: null };
  const res = await (api.supabase as unknown as ResumesClient)
    .from('workspace_files')
    .select(COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .eq('source_system', RESUME_SOURCE_SYSTEM)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  return { data: asRows(res.data), error: res.error };
}

export const grantResumesApi = {
  list: listGrantResumes,
};
