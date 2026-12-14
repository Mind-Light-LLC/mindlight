import type { Aspiration, Mission, Pillar, VoiceProfile } from '@api';

import type {
  MissionLedgerAspiration,
  MissionLedgerAttribution,
  MissionLedgerMission,
  MissionLedgerPillar,
  MissionLedgerSnapshot,
  MissionLedgerSource,
  MissionLedgerSourceClass,
  MissionLedgerVoiceProfile,
} from '../fixtures/missionLedgerFixture';

/**
 * Map live Ledger rows onto the snapshot shape the review flow renders.
 *
 * Two shapes exist for historical reasons: the DB rows (`@api` types, derived
 * from `src/types/supabase.ts`) and the fixture shape the Wave 0 views were
 * built against. The review flow consumes the fixture shape, so this is the
 * adapter that was missing between the bootstrapper's output and the surface
 * meant to review it.
 *
 * Column names verified against the live database on 2026-08-26 rather than
 * against the migration, per `.claude/rules/schema-truth.md`.
 */

/** `source_system` the bootstrapper stamps on every row it writes. */
export const BOOTSTRAP_SOURCE_SYSTEM = 'bootstrap-from-public-data';

/** One entry of the `source_attribution` jsonb map, as the edge function writes it. */
interface LedgerFieldAttribution {
  source?: string;
  source_ref?: string | null;
  source_confidence?: string | null;
  ingested_at?: string | null;
  evidence?: string | null;
}

function attributionEntries(raw: unknown): LedgerFieldAttribution[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  return Object.values(raw as Record<string, unknown>).filter(
    (v): v is LedgerFieldAttribution => !!v && typeof v === 'object' && !Array.isArray(v),
  );
}

/**
 * Collapse the per-field attribution map to the single source label the badge
 * shows. The bootstrapper writes one entry per field and they are usually
 * homogeneous; when they are not, the first entry wins because the badge has
 * room for one label and the per-field detail lives in the row itself.
 */
function resolveSource(sourceSystem: string | null, raw: unknown): MissionLedgerSource {
  const first = attributionEntries(raw)[0];
  switch (first?.source) {
    case 'irs_990':
    case 'irs_bmf':
      return 'imported_irs_990';
    case 'candid':
      return 'imported_candid';
    case 'website_crawl':
    case 'website':
      return 'imported_website';
    default:
      break;
  }
  return sourceSystem === BOOTSTRAP_SOURCE_SYSTEM ? 'phil_bootstrap' : 'admin_edit';
}

function resolveSourceClass(source: MissionLedgerSource): MissionLedgerSourceClass | null {
  switch (source) {
    case 'imported_irs_990':
      return 'official';
    case 'imported_candid':
    case 'imported_website':
    case 'phil_bootstrap':
      return 'structured_public';
    case 'admin_edit':
      return 'verified_internal';
    default:
      return null;
  }
}

/** Only a website crawl carries a `source_ref` that is a URL worth linking. */
function resolveSourceUrl(raw: unknown): string | null {
  for (const entry of attributionEntries(raw)) {
    const ref = entry.source_ref;
    if (typeof ref === 'string' && /^https?:\/\//i.test(ref)) return ref;
  }
  return null;
}

function buildAttribution(row: {
  source_system: string | null;
  source_attribution: unknown;
  updated_at: string;
}): MissionLedgerAttribution {
  const source = resolveSource(row.source_system, row.source_attribution);
  return {
    source,
    updatedAt: row.updated_at,
    // Bootstrap rows have no human author. Admin edits get their label from the
    // revision history panel, which reads `updated_by` against profiles; this
    // envelope stays null rather than showing a raw uuid.
    authorLabel: null,
    sourceUrl: resolveSourceUrl(row.source_attribution),
    sourceClass: resolveSourceClass(source),
  };
}

/** jsonb arrays arrive as unknown; keep only the strings. */
function toStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function mapMission(row: Mission | null): MissionLedgerMission | null {
  if (!row) return null;
  return {
    id: row.id,
    nonprofitId: row.nonprofit_id,
    statement: row.mission_statement ?? null,
    narrative: row.theory_of_change ?? row.vision_statement ?? null,
    // The Ledger has no publish column; a row that has never been revised past
    // its bootstrap state is not published, so this stays null until an admin
    // accepts it and the row's source_system moves off the bootstrap marker.
    publishedAt: row.source_system === BOOTSTRAP_SOURCE_SYSTEM ? null : row.updated_at,
    attribution: buildAttribution(row),
  };
}

function mapPillar(row: Pillar): MissionLedgerPillar {
  return {
    id: row.id,
    nonprofitId: row.nonprofit_id,
    name: row.name,
    summary: row.description ?? '',
    orderIndex: row.display_order,
    archivedAt: row.archived_at ?? null,
    attribution: buildAttribution(row),
  };
}

function mapAspiration(row: Aspiration): MissionLedgerAspiration {
  return {
    id: row.id,
    nonprofitId: row.nonprofit_id,
    pillarId: row.pillar_id ?? null,
    headline: row.title,
    horizon: row.target_horizon ?? null,
    status: row.retired_at ? 'retired' : 'active',
    attribution: buildAttribution(row),
  };
}

function mapVoiceProfile(row: VoiceProfile | null): MissionLedgerVoiceProfile | null {
  if (!row) return null;
  return {
    id: row.id,
    nonprofitId: row.nonprofit_id,
    // `tone` is one free-text column; the view wants descriptors. Split on
    // commas so "warm, direct, plainspoken" renders as three chips, and fall
    // back to the whole string when it is a sentence rather than a list.
    toneDescriptors: (row.tone ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    doExamples: toStringArray(row.do_examples),
    dontExamples: toStringArray(row.dont_examples),
    attribution: buildAttribution(row),
  };
}

export interface LedgerRowSet {
  nonprofitId: string;
  mission: Mission | null;
  pillars: Pillar[];
  aspirations: Aspiration[];
  voiceProfile: VoiceProfile | null;
}

/**
 * `isBootstrapping` means "there is nothing to review yet", NOT "nobody has
 * accepted this yet". `MissionLedgerReviewFlow` renders its loading skeleton
 * whenever this is true, so deriving it from the unaccepted state would hide a
 * perfectly good composed starter behind a spinner forever — the review surface
 * would never show the thing it exists to review.
 *
 * The route sets it true separately while a bootstrap call is actually in
 * flight. That is the only other case where a skeleton is the right render.
 */
function deriveIsBootstrapping(rows: LedgerRowSet): boolean {
  return isEmptyLedger(rows);
}

function deriveLastRevisedAt(rows: LedgerRowSet): string | null {
  const stamps: string[] = [
    ...(rows.mission ? [rows.mission.updated_at] : []),
    ...rows.pillars.map((p) => p.updated_at),
    ...rows.aspirations.map((a) => a.updated_at),
    ...(rows.voiceProfile ? [rows.voiceProfile.updated_at] : []),
  ].filter(Boolean);
  if (stamps.length === 0) return null;
  return stamps.reduce((latest, s) => (s > latest ? s : latest));
}

export function toReviewSnapshot(rows: LedgerRowSet): MissionLedgerSnapshot {
  return {
    nonprofitId: rows.nonprofitId,
    mission: mapMission(rows.mission),
    // Archived pillars are not part of a starter review.
    pillars: rows.pillars.filter((p) => !p.archived_at).map(mapPillar),
    aspirations: rows.aspirations.map(mapAspiration),
    voiceProfile: mapVoiceProfile(rows.voiceProfile),
    isBootstrapping: deriveIsBootstrapping(rows),
    lastRevisedAt: deriveLastRevisedAt(rows),
  };
}

/** True when the org has no Ledger content at all, so there is nothing to review. */
export function isEmptyLedger(rows: LedgerRowSet): boolean {
  return (
    !rows.mission?.mission_statement &&
    rows.pillars.length === 0 &&
    rows.aspirations.length === 0 &&
    !rows.voiceProfile
  );
}

/**
 * True when the bootstrapper has already run against this org.
 *
 * Read off the mission row, which the bootstrapper upserts on every run even
 * when the extractors find no text, and which every team member can read
 * (`nonprofit_mission_select` is `is_member_of_tenant`). The voice profile
 * would be the richer signal but it is admin-only at the RLS layer, so a
 * staff-tier viewer sees null and would otherwise look like a never-run org
 * and re-trigger a website crawl on every visit.
 *
 * This is what stops "the extractors found nothing" from being retried forever.
 * An admin who wants another attempt has `runBootstrap`.
 */
export function hasBootstrapRun(rows: LedgerRowSet): boolean {
  const rowsToCheck: Array<{ source_system: string | null }> = [
    ...(rows.mission ? [rows.mission] : []),
    ...rows.pillars,
    ...rows.aspirations,
    ...(rows.voiceProfile ? [rows.voiceProfile] : []),
  ];
  return rowsToCheck.some((r) => r.source_system === BOOTSTRAP_SOURCE_SYSTEM);
}
