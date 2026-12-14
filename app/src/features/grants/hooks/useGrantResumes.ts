import { useCallback, useEffect, useState } from 'react';
import { grantResumesApi, uploadWorkspaceFile } from '@api';
import type { ResumeFileRow } from '@api';

/**
 * Resumes, attached to the people they belong to.
 *
 * NO NEW TABLE, AND THE REASON IS IN THE COLUMNS. `workspace_files` already
 * carries `source_system` (free text, verified: the only CHECK on that table is
 * on `discipline`) and `source_record_id`, which is exactly the "what row does
 * this file belong to" slot. A resume is therefore a workspace file tagged
 * `source_system = 'resume'` whose `source_record_id` is the `nonprofit_team.id`
 * of the person. Adding a `resumes` table would duplicate storage, RLS, and the
 * upload path for a file that is already a workspace file.
 *
 * `discipline` is a CHECK column and 'personnel' is not one of its five values
 * ('development' | 'donors' | 'events' | 'finances' | 'programs'), so resumes
 * file under 'development': a resume is uploaded here to go INTO a grant, which
 * is fundraising material. Widening the CHECK would be a migration for a
 * distinction nothing reads.
 */

/** The CHECK-permitted discipline a grant resume files under. */
const RESUME_DISCIPLINE = 'development';

export interface ResumeFile {
  id: string;
  /** `nonprofit_team.id` of the person this resume belongs to. */
  teamMemberId: string;
  title: string;
  publicUrl: string | null;
  uploadedAt: string | null;
}

export interface UseGrantResumes {
  /** Resume by team member id. A member with no entry has no resume on file. */
  byMember: Record<string, ResumeFile>;
  loading: boolean;
  error: string | null;
  uploadingFor: string | null;
  /** Attach a resume to one person. Resolves false when the upload failed. */
  attach: (teamMemberId: string, file: File) => Promise<boolean>;
  refresh: () => void;
}

/** A row with no owner cannot be shown against a person, so it is dropped. */
function toResume(raw: ResumeFileRow): ResumeFile | null {
  if (!raw.source_record_id) return null;
  return {
    id: raw.id,
    teamMemberId: raw.source_record_id,
    title: raw.title ?? 'Resume',
    publicUrl: raw.public_url,
    uploadedAt: raw.created_at,
  };
}

/**
 * Read every resume on file for an org, and attach new ones.
 *
 * The map is keyed by person rather than returned as a list because every caller
 * asks the same question: does THIS person have a resume. A list would make each
 * of them re-derive that.
 */
export function useGrantResumes(nonprofitId: string | null | undefined): UseGrantResumes {
  const [byMember, setByMember] = useState<Record<string, ResumeFile>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setByMember({});
      // Returns a cleanup on every path so the effect has one exit shape.
      return () => {
        cancelled = true;
      };
    }
    setLoading(true);
    setError(null);

    void (async () => {
      const { data, error: readError } = await grantResumesApi.list(nonprofitId);
      if (cancelled) return;
      if (readError) {
        // An unreadable list is NOT "nobody has a resume". Saying so would tell a
        // writer to go chase documents that are already on file.
        setError(readError.message ?? 'Could not load resumes.');
        setLoading(false);
        return;
      }
      const next: Record<string, ResumeFile> = {};
      // Newest first from the query, so the FIRST row per person wins and a
      // re-upload replaces what the writer sees.
      for (const row of data) {
        const resume = toResume(row);
        if (resume && !next[resume.teamMemberId]) next[resume.teamMemberId] = resume;
      }
      setByMember(next);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [nonprofitId, tick]);

  const attach = useCallback(
    async (teamMemberId: string, file: File): Promise<boolean> => {
      if (!nonprofitId) return false;
      setUploadingFor(teamMemberId);
      try {
        const { error: uploadError } = await uploadWorkspaceFile({
          nonprofitId,
          file,
          source: 'resume',
          discipline: RESUME_DISCIPLINE,
          sourceRecordId: teamMemberId,
        });
        if (uploadError) {
          setError(uploadError.message ?? 'That resume could not be uploaded.');
          return false;
        }
        setError(null);
        refresh();
        return true;
      } finally {
        setUploadingFor(null);
      }
    },
    [nonprofitId, refresh],
  );

  return { byMember, loading, error, uploadingFor, attach, refresh };
}
