import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * GRANT KB DOMAIN API (Wave 4 data flywheel)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Thin edge-function bindings for the "approved answer capture + Past Answers
 * library" flywheel. Capture writes an approved grant section back into
 * nonprofit_knowledge_base with provenance (grant-kb-capture); searchPastAnswers
 * reuses the existing semantic search over those captured rows
 * (grant-knowledge-search).
 *
 * Score integrity: captured answers are a private operational store for the
 * org's own grant writing and never influence the Verification Score or any
 * trust/rank signal (rows are written is_verified = false server-side).
 */

export interface CaptureApprovedSectionParams {
  /** grant_application_sections.id of the just-approved section. */
  sectionId: string;
}

export interface ExtractPastGrantParams {
  /** workspace_files.id of a document uploaded with source 'past_grant'. */
  fileId: string;
  funderName?: string | null;
  /** Only when the UPLOADER stated it. Never inferred from the document. */
  outcome?: 'awarded' | 'declined' | 'unknown';
}

export interface ExtractPastGrantResult {
  extracted: number;
  fileName: string;
}

/** Why a captured answer is not current. */
export type AnswerSupersedeKind = 'superseded' | 'abandoned';

export const grantKbApi = {
  /**
   * Read an uploaded past application and fill the Answer Library from it.
   *
   * Idempotent: source_refs are derived from the file id and answer position, so
   * re-running updates the same rows instead of duplicating the org's library.
   * The edge action refuses a file that was not uploaded as a past grant.
   */
  extractPastGrant: (params: ExtractPastGrantParams) =>
    api.invoke('grant-kb-capture', {
      action: 'extract_past_grant',
      file_id: params.fileId,
      funder_name: params.funderName ?? null,
      outcome: params.outcome ?? 'unknown',
    }),

  /**
   * Capture an approved grant section into the knowledge base (idempotent).
   * Fire-and-forget from the caller's perspective: capture failures must never
   * block the approve action (see useGrantSectionApprove).
   */
  captureApprovedSection: (params: CaptureApprovedSectionParams) =>
    api.invoke('grant-kb-capture', { action: 'capture', section_id: params.sectionId }),

  /**
   * Semantic search over captured past answers (Voyage embed + pgvector RPC via
   * the shared grant-knowledge-search edge function). The provider filters the
   * returned chunks to source_type='grant_answer'.
   */
  searchPastAnswers: (nonprofitId: string, query: string, matchCount = 6) =>
    api.invoke('grant-knowledge-search', {
      action: 'search',
      nonprofitId,
      query,
      matchCount,
    }),

  /**
   * Mark a captured answer as not current. Phil skips it on retrieval. The row
   * stays so the library can still show history.
   */
  markNotCurrent: (entryId: string, kind: AnswerSupersedeKind = 'abandoned') =>
    api.update('nonprofit_knowledge_base', entryId, {
      superseded_at: new Date().toISOString(),
      supersede_kind: kind,
    }),

  /** Clear the not-current mark so retrieval can use the answer again. */
  restoreCurrent: (entryId: string) =>
    api.update('nonprofit_knowledge_base', entryId, {
      superseded_at: null,
      supersede_kind: null,
    }),
};
