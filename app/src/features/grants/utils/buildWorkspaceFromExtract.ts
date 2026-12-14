/**
 * Wave 1: persist a parsed NOFO extract into the grant workspace DB tables.
 *
 * This is the thin DB-write shell that wraps the pure mapper at
 * ../intake/buildWorkspaceFromExtract. It receives the user's JWT Supabase
 * client (never service-role), checks idempotency before inserting, and
 * returns the created IDs.
 *
 * The pure mapper (../intake/buildWorkspaceFromExtract) owns the
 * NOFO -> SectionSeed / MilestoneSeed derivation logic. This file owns only
 * the idempotency check + DB writes.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildWorkspaceFromExtract as deriveSeeds,
  type NofoExtract,
} from '../intake/buildWorkspaceFromExtract';

export type { NofoExtract } from '../intake/buildWorkspaceFromExtract';

/**
 * Opaque Supabase client type for this writer. Wave 0 tables
 * (grant_application_sections, grant_milestones) are not yet in the generated
 * src/types/supabase.ts -- they require `npm run types:supabase` after Wave 0
 * migrations land. `SupabaseClient` without a type argument defaults to the
 * library's own `any` schema, which is safe here and avoids an explicit `any`
 * in this file. Once types:supabase is run, callers may pass
 * `SupabaseClient<Database>` and this type is structurally compatible.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Wave 0 tables not in generated types yet; see comment above
type OpaqueSupabaseClient = SupabaseClient<any>;

export interface BuildWorkspaceInput {
  /** The nonprofit_grant_applications.id for the application being scaffolded. */
  applicationId: string;
  /** The nonprofit's ID -- required for the RLS tenant column. */
  nonprofitId: string;
  /** Raw solicitation_parsed object from the parse-rfp-intake response grant row. */
  nofoExtract: NofoExtract | null | undefined;
  /**
   * Supabase client initialised with the user's JWT (never service-role).
   * RLS on grant_application_sections / grant_milestones enforces org scope.
   */
  client: OpaqueSupabaseClient;
}

export interface BuildWorkspaceResult {
  sectionIds: string[];
  milestoneIds: string[];
  /** true when the application already had sections (idempotency guard fired). */
  skipped: boolean;
}

/**
 * Idempotently scaffold a grant workspace from a parsed NOFO extract.
 *
 * Before any insert the function queries grant_application_sections for rows
 * matching applicationId. If any exist it returns { skipped: true } and makes
 * no writes. The same guard applies to grant_milestones: if milestone rows
 * already exist, the milestone insert is skipped while sections are still
 * written (each table is guarded independently).
 *
 * A DB error from Supabase is re-thrown so the caller can surface it.
 */
export async function buildWorkspaceFromExtract(
  input: BuildWorkspaceInput,
): Promise<BuildWorkspaceResult> {
  const { applicationId, nonprofitId, nofoExtract, client } = input;

  // ── Idempotency check: sections ──────────────────────────────────────────
  const { data: existingSections, error: existingErr } = await client
    .from('grant_application_sections')
    .select('id')
    .eq('application_id', applicationId)
    .limit(1);

  if (existingErr) {
    throw new Error(existingErr.message);
  }

  if (existingSections && existingSections.length > 0) {
    // Workspace already scaffolded -- return skipped without writing.
    return { sectionIds: [], milestoneIds: [], skipped: true };
  }

  // ── Derive seeds from the pure mapper ────────────────────────────────────
  const { sections, milestones } = deriveSeeds(nofoExtract);

  // ── Insert sections ───────────────────────────────────────────────────────
  const sectionIds: string[] = [];

  if (sections.length > 0) {
    const sectionRows = sections.map((s) => ({
      application_id: applicationId,
      nonprofit_id: nonprofitId,
      order_index: s.order_index,
      title: s.title,
      question_text: s.question_text,
      page_limit: s.page_limit,
      kind: s.kind,
      source_context: s.source_context,
      status: 'not_started' as const,
    }));

    const { data: insertedSections, error: sectionErr } = await client
      .from('grant_application_sections')
      .insert(sectionRows)
      .select('id');

    if (sectionErr) {
      throw new Error(sectionErr.message);
    }

    if (insertedSections) {
      for (const row of insertedSections) {
        if (typeof row.id === 'string') sectionIds.push(row.id);
      }
    }
  }

  // ── Idempotency check: milestones ─────────────────────────────────────────
  const { data: existingMilestones, error: existingMilestoneErr } = await client
    .from('grant_milestones')
    .select('id')
    .eq('application_id', applicationId)
    .limit(1);

  if (existingMilestoneErr) {
    throw new Error(existingMilestoneErr.message);
  }

  // ── Insert milestones ─────────────────────────────────────────────────────
  const milestoneIds: string[] = [];

  if (milestones.length > 0 && !(existingMilestones && existingMilestones.length > 0)) {
    const milestoneRows = milestones.map((m) => ({
      application_id: applicationId,
      nonprofit_id: nonprofitId,
      title: m.title,
      kind: m.kind,
      due_date: m.due_date,
      order_index: m.order_index,
      source: m.source,
      source_context: m.source_context,
      status: 'open' as const,
    }));

    const { data: insertedMilestones, error: milestoneErr } = await client
      .from('grant_milestones')
      .insert(milestoneRows)
      .select('id');

    if (milestoneErr) {
      throw new Error(milestoneErr.message);
    }

    if (insertedMilestones) {
      for (const row of insertedMilestones) {
        if (typeof row.id === 'string') milestoneIds.push(row.id);
      }
    }
  }

  return { sectionIds, milestoneIds, skipped: false };
}
