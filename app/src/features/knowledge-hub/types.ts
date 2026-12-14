/**
 * Knowledge Hub feature types.
 *
 * Ported from the retired `PhilMemoryModal/philMemoryModalTypes.ts` (minus the
 * modal variant and the short-term chat message shape, both retired with the
 * old console). These narrow the loosely-typed `intelligenceApi` envelopes at
 * the feature boundary, exactly as the old controller did.
 */

/** Effective Phil memory quota vs usage (Edge `memory-quota-status` / DB rollup). */
export type MemoryQuotaSnapshot = {
  usageBytes: number;
  quotaBytes: number;
  remainingBytes: number;
  percentUsed: number;
  breakdown?: {
    candidateBytes: number;
    activeBytes: number;
    approvedBytes: number;
  };
};

/**
 * A workspace team row, as the dashboard payload actually delivers it.
 *
 * The fetch is `select('*, profiles:profiles_public(*)')`, so every one of these
 * columns has been arriving all along. This type declared five of them, and the
 * Body of Knowledge projected two, which is why Phil's account of an
 * organization's people was a list of "name: role" and nothing else: no
 * position, no tenure, no reporting line, no bio, no face. The data was never
 * missing, only discarded at the projection.
 */
export type TeamMember = {
  id?: string;
  profile_id?: string;
  role?: string;
  full_name?: string;
  /** Their actual position, which `role` (admin/staff) is not. */
  job_title?: string | null;
  department?: string | null;
  /** What they say about themselves. */
  bio?: string | null;
  /** Start date. Tenure is derived from this, never stored. */
  joined_at?: string | null;
  /** `nonprofit_team.id` of whoever they report to. Resolved to a name. */
  reports_to_team_member_id?: string | null;
  linkedin_url?: string | null;
  status?: string | null;
  profiles?: { full_name?: string; avatar_url?: string | null };
};

export type MemoryEntry = {
  id: string;
  assistant_key?: string;
  memory_type?: string;
  status?: string;
  scope?: string;
  visibility?: string;
  profile_id?: string | null;
  entity_version?: number | null;
  content?: string;
  nonprofit_id?: string;
  conversation_id?: string | null;
  task_id?: string | null;
  structured_payload?: Record<string, unknown>;
  confidence?: number;
  pinned?: boolean;
  source_refs?: Array<{ source?: string }>;
  expires_at?: string | null;
  approved_by?: string | null;
  created_at?: string;
  updated_at?: string;
  supersedes_id?: string | null;
  content_bytes?: number;
  /** Provenance (the attestation moat): did the org provide this, or did Phil infer it? */
  provided_or_inferred?: 'provided' | 'inferred' | string | null;
  /** Bi-temporal provenance: when Phil observed the fact and its validity window. */
  observed_at?: string | null;
  valid_from?: string | null;
  valid_to?: string | null;
  /** Durable integrity hash (sha256 hex of raw content). */
  content_hash?: string | null;
};

export type WorkItem = {
  id?: string;
  requested_by?: string;
  entity_version?: number | null;
  title?: string;
  assistant_key?: string;
  status?: string;
  capability_key?: string;
  description?: string;
  resolution_note?: string;
};

/** The memory document row behind the About narrative (phil_memory_documents). */
export type MemoryDocumentRow = {
  id?: string | null;
  title?: string | null;
  content?: string | null;
  /**
   * The section map the writer stores alongside `content` (jsonb, defaults to `{}`).
   * The edge read has always returned it; the client just never declared or used it.
   * Shape is `{ sections: [{ id, title, body }] }`, and `body` is still Markdown, so
   * it goes through `parseNarrativeDocument` rather than being rendered directly.
   * Typed as `unknown` on purpose: it is untrusted jsonb, so the parser must guard it.
   */
  structured_sections?: unknown;
  entity_version?: number | string | null;
  updated_at?: string | null;
  last_compiled_at?: string | null;
};
