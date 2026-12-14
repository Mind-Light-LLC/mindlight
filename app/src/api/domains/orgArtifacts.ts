/**
 * @module api/domains/orgArtifacts
 *
 * Data access for `org_artifacts` and `org_artifact_versions`: the artifact doc
 * tree, its checkpoint snapshots, and the citation containment probe.
 *
 * Rides the user-session client, so org membership RLS (`nonprofit_team`) is the
 * gate. There is no service-role path here on purpose: an artifact is org data
 * and nothing about editing one needs to escape the caller's tenancy.
 *
 * TWO PROJECTIONS, AND WHY IT MATTERS.
 *
 * `doc` is the whole document and is the largest column on the row by orders of
 * magnitude. The list view needs a title, a kind and a timestamp; pulling 50
 * board reports to render 50 list rows would move megabytes to paint a sidebar.
 * So `list` selects SUMMARY_COLUMNS (no `doc`, no `citation_refs`) and only
 * `get` pays for the document.
 *
 * Both select strings are written as LITERALS rather than joined from an array.
 * supabase-js parses the select string at the TYPE level, so a computed string
 * widens the row type to something that no longer catches a column that does not
 * exist, which is the failure `verify:projection` exists to prevent.
 *
 * Following the `@api` contract: nothing here throws. Every call returns its
 * error in the result, so callers MUST destructure and check `error` rather than
 * treating a resolved promise as success.
 */

import api from '@api/client';

/** Lifecycle states an artifact can hold. Mirrors the table CHECK. */
export type OrgArtifactLifecycle = 'draft' | 'in_review' | 'approved' | 'published' | 'archived';

/** Visibility tiers. Mirrors the table CHECK. */
export type OrgArtifactVisibility = 'internal' | 'shared' | 'public';

/** Why a version snapshot was taken. Mirrors the table CHECK. */
export type OrgArtifactVersionReason =
  'generated' | 'checkpoint' | 'approved' | 'published' | 'restored';

/** List-row shape: everything except the document itself. */
export interface OrgArtifactSummary {
  id: string;
  nonprofitId: string;
  kind: string;
  title: string;
  lifecycleState: OrgArtifactLifecycle;
  visibility: OrgArtifactVisibility;
  skillSlug: string | null;
  templateSlug: string | null;
  parentArtifactId: string | null;
  version: number;
  publishedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** A full artifact, document included. */
export interface OrgArtifact extends OrgArtifactSummary {
  /** The ProseMirror document tree. Opaque here; `@features/artifacts` reads it. */
  doc: Record<string, unknown>;
}

const SUMMARY_COLUMNS =
  'id, nonprofit_id, kind, title, lifecycle_state, visibility, skill_slug, template_slug, parent_artifact_id, version, published_at, created_at, updated_at';

const FULL_COLUMNS =
  'id, nonprofit_id, kind, title, lifecycle_state, visibility, skill_slug, template_slug, parent_artifact_id, version, published_at, created_at, updated_at, doc';

/**
 * Default page size for both list reads.
 *
 * Unbounded reads are the QH-01 finding, and the reasoning is not merely
 * stylistic: an org that has produced thousands of artifacts would otherwise
 * transfer all of them to paint one sidebar. Callers that genuinely need more
 * pass `limit` explicitly, which keeps the bound a decision rather than an
 * accident.
 */
const DEFAULT_LIMIT = 200;

const LIFECYCLES: ReadonlySet<string> = new Set([
  'draft',
  'in_review',
  'approved',
  'published',
  'archived',
]);
const VISIBILITIES: ReadonlySet<string> = new Set(['internal', 'shared', 'public']);

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** Normalize a summary row; null when identity is missing (fail closed). */
function toSummary(raw: unknown): OrgArtifactSummary | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = str(row.id);
  const nonprofitId = str(row.nonprofit_id);
  const kind = str(row.kind);
  if (!id || !nonprofitId || !kind) return null;
  return {
    id,
    nonprofitId,
    kind,
    title: typeof row.title === 'string' ? row.title : 'Untitled',
    lifecycleState: LIFECYCLES.has(row.lifecycle_state as string)
      ? (row.lifecycle_state as OrgArtifactLifecycle)
      : 'draft',
    visibility: VISIBILITIES.has(row.visibility as string)
      ? (row.visibility as OrgArtifactVisibility)
      : 'internal',
    skillSlug: str(row.skill_slug),
    templateSlug: str(row.template_slug),
    parentArtifactId: str(row.parent_artifact_id),
    version: typeof row.version === 'number' ? row.version : 1,
    publishedAt: str(row.published_at),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  };
}

/** The empty ProseMirror document, matching the column default. */
export const EMPTY_DOC: Record<string, unknown> = { type: 'doc', content: [] };

function toArtifact(raw: unknown): OrgArtifact | null {
  const summary = toSummary(raw);
  if (!summary) return null;
  const row = asRecord(raw);
  return { ...summary, doc: asRecord(row?.doc) ?? EMPTY_DOC };
}

export interface CreateOrgArtifactInput {
  nonprofitId: string;
  kind: string;
  title: string;
  doc?: Record<string, unknown>;
  skillSlug?: string | null;
  philRunId?: string | null;
  templateSlug?: string | null;
  parentArtifactId?: string | null;
}

export const orgArtifactsApi = {
  /**
   * One org's artifacts, newest first. `kind` narrows to a document type and is
   * the leading edge of `org_artifacts_org_kind_updated_idx`, so a filtered list
   * is an index range scan rather than a filter over the org's whole shelf.
   */
  list: async (
    nonprofitId: string,
    kind?: string,
    limit: number = DEFAULT_LIMIT,
  ): Promise<{ data: OrgArtifactSummary[]; error: unknown | null }> => {
    // `.limit()` sits in the SAME chain as `.from()` rather than after the
    // optional `.eq('kind')`, so the bound is visible to the query-hygiene
    // scanner, which cannot follow it across the reassignment. Filter order does
    // not matter to PostgREST; scanner legibility does.
    let query = api.supabase
      .from('org_artifacts')
      .select(SUMMARY_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false })
      .limit(limit);
    if (kind) query = query.eq('kind', kind);
    const result = await query;
    if (result.error) return { data: [], error: result.error };
    const rows = Array.isArray(result.data) ? result.data : [];
    return {
      data: rows.map(toSummary).filter((r): r is OrgArtifactSummary => r !== null),
      error: null,
    };
  },

  /** One artifact including its document. */
  get: async (id: string): Promise<{ data: OrgArtifact | null; error: unknown | null }> => {
    const result = await api.supabase
      .from('org_artifacts')
      .select(FULL_COLUMNS)
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    if (result.error) return { data: null, error: result.error };
    return { data: toArtifact(result.data), error: null };
  },

  /** Create an artifact. RLS decides whether the caller may write to this org. */
  create: async (
    input: CreateOrgArtifactInput,
  ): Promise<{ data: OrgArtifact | null; error: unknown | null }> => {
    const result = await api.supabase
      .from('org_artifacts')
      .insert({
        nonprofit_id: input.nonprofitId,
        kind: input.kind,
        title: input.title,
        doc: input.doc ?? EMPTY_DOC,
        skill_slug: input.skillSlug ?? null,
        phil_run_id: input.philRunId ?? null,
        template_slug: input.templateSlug ?? null,
        parent_artifact_id: input.parentArtifactId ?? null,
      })
      .select(FULL_COLUMNS)
      .maybeSingle();
    if (result.error) return { data: null, error: result.error };
    return { data: toArtifact(result.data), error: null };
  },

  /**
   * Autosave. Updates the CURRENT document in place and writes no version row.
   *
   * This is the hot path: it fires while somebody types. Snapshotting here would
   * make history O(keystrokes), so checkpoints are explicit and go through
   * `snapshot` instead. `updated_at` is maintained by the table trigger rather
   * than sent from the client, so a wrong clock cannot reorder the list.
   */
  saveDoc: async (
    id: string,
    doc: Record<string, unknown>,
  ): Promise<{ ok: boolean; error: unknown | null }> => {
    const result = await api.supabase.from('org_artifacts').update({ doc }).eq('id', id);
    return { ok: !result.error, error: result.error ?? null };
  },

  /** Rename, without touching the document. */
  setTitle: async (id: string, title: string): Promise<{ ok: boolean; error: unknown | null }> => {
    const result = await api.supabase.from('org_artifacts').update({ title }).eq('id', id);
    return { ok: !result.error, error: result.error ?? null };
  },

  /** Move an artifact along its lifecycle. */
  setLifecycle: async (
    id: string,
    lifecycleState: OrgArtifactLifecycle,
  ): Promise<{ ok: boolean; error: unknown | null }> => {
    const patch: Record<string, unknown> = { lifecycle_state: lifecycleState };
    if (lifecycleState === 'published') patch.published_at = new Date().toISOString();
    const result = await api.supabase.from('org_artifacts').update(patch).eq('id', id);
    return { ok: !result.error, error: result.error ?? null };
  },

  /**
   * Take an immutable checkpoint of the current document and bump the version.
   *
   * Reads the current row first rather than copying client state, so the
   * snapshot is what the database holds and not what this tab believes. Two
   * statements rather than one RPC for now: the unique (artifact_id, version)
   * constraint makes a concurrent double-snapshot fail loudly on the second
   * writer instead of silently producing two rows at one version.
   */
  snapshot: async (
    id: string,
    reason: OrgArtifactVersionReason = 'checkpoint',
  ): Promise<{ version: number | null; error: unknown | null }> => {
    const current = await api.supabase
      .from('org_artifacts')
      .select('id, nonprofit_id, version, doc')
      .eq('id', id)
      .maybeSingle();
    if (current.error) return { version: null, error: current.error };
    const row = asRecord(current.data);
    const nonprofitId = str(row?.nonprofit_id);
    if (!row || !nonprofitId) return { version: null, error: new Error('artifact not found') };
    const version = typeof row.version === 'number' ? row.version : 1;

    const inserted = await api.supabase.from('org_artifact_versions').insert({
      artifact_id: id,
      nonprofit_id: nonprofitId,
      version,
      doc: row.doc ?? EMPTY_DOC,
      reason,
    });
    if (inserted.error) return { version: null, error: inserted.error };

    const bumped = await api.supabase
      .from('org_artifacts')
      .update({ version: version + 1 })
      .eq('id', id);
    if (bumped.error) return { version: null, error: bumped.error };
    return { version, error: null };
  },

  /**
   * Artifacts citing a given evidence row, e.g. `outcome:9f2a…`.
   *
   * Uses jsonb containment against `citation_refs`, which is a GENERATED column
   * with a `jsonb_path_ops` GIN index, so this is an index probe rather than a
   * scan over every document in the org. This is what makes "what did we say
   * about this outcome, and where" answerable at all.
   *
   * NOTE it answers WHICH artifacts, not how many times: `citation_refs` holds
   * duplicates by construction (see the migration header). Counting is a
   * document walk, in `@features/artifacts`.
   */
  citing: async (
    nonprofitId: string,
    ref: string,
    limit: number = DEFAULT_LIMIT,
  ): Promise<{ data: OrgArtifactSummary[]; error: unknown | null }> => {
    const result = await api.supabase
      .from('org_artifacts')
      .select(SUMMARY_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .contains('citation_refs', [ref])
      .order('updated_at', { ascending: false })
      .limit(limit);
    if (result.error) return { data: [], error: result.error };
    const rows = Array.isArray(result.data) ? result.data : [];
    return {
      data: rows.map(toSummary).filter((r): r is OrgArtifactSummary => r !== null),
      error: null,
    };
  },

  /** Soft delete. There is no DELETE policy; removal is an UPDATE by design. */
  remove: async (id: string): Promise<{ ok: boolean; error: unknown | null }> => {
    const result = await api.supabase
      .from('org_artifacts')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);
    return { ok: !result.error, error: result.error ?? null };
  },
};
