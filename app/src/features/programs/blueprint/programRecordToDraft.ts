/**
 * Map an existing program record into a ProgramDraftPayload for the edit
 * prefill, capturing a `passthrough` bag of the columns the sheet does not
 * expose (assigned_staff, campaign_id, cover_image_url, kpis, and the full
 * existing workspace_config) so `toUpdateData` can round-trip them and edits
 * never drop data.
 *
 * The same mapper tolerantly handles a partial Phil `open_creation_flow` seed,
 * which carries its typed fields under a nested `programSpec`.
 */
import { asRecord, PROVENANCE_DRIVERS } from '@features/creation-studio';
import type { ProvenanceDriver } from '@features/creation-studio';
import type { ProgramDraftPayload } from './programDraftContract';

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toDrivers(value: unknown): ProvenanceDriver[] {
  if (!Array.isArray(value)) return [];
  const allowed = PROVENANCE_DRIVERS as readonly string[];
  return value.filter((d): d is ProvenanceDriver => typeof d === 'string' && allowed.includes(d));
}

const PASSTHROUGH_KEYS = [
  'assigned_staff',
  'campaign_id',
  'cover_image_url',
  'kpis',
  'workspace_config',
] as const;

export function programRecordToDraft(record: Record<string, unknown>): ProgramDraftPayload {
  const spec = asRecord(record.programSpec) ?? {};
  const workspaceConfig = asRecord(record.workspace_config);
  const creationContext = asRecord(workspaceConfig?.creation_context);

  const passthrough: Record<string, unknown> = {};
  for (const key of PASSTHROUGH_KEYS) {
    if (key in record) passthrough[key] = record[key];
  }

  const blueprintId =
    str(record.templateId) ??
    str(workspaceConfig?.created_from_template) ??
    str(creationContext?.blueprintId);

  return {
    name: str(record.name) ?? str(spec.name) ?? '',
    description: str(record.description) ?? str(spec.description),
    category: str(record.category) ?? str(spec.category),
    budget: num(record.budget) ?? num(spec.budget),
    frequency: str(record.frequency) ?? str(spec.frequency),
    start_date: str(record.start_date) ?? str(spec.startDate),
    staff_count: num(record.staff_count),
    beneficiaries_served: num(record.beneficiaries_served),
    location: str(record.location) ?? str(spec.location),
    // Editing must round-trip who runs the program, or opening the sheet and
    // saving would silently unassign everyone.
    assigned_staff: Array.isArray(record.assigned_staff)
      ? record.assigned_staff.filter((v): v is string => typeof v === 'string' && v.trim() !== '')
      : [],
    lead_team_member_id: str(record.lead_team_member_id),
    status: str(record.status) ?? str(spec.status) ?? 'planning',
    color: str(record.color),
    // Editing must round-trip the public face too. These were passthrough-only
    // until the sheet gained controls for them; reading them here is what stops
    // an edit from clearing a cover somebody set.
    cover_image_url: str(record.cover_image_url),
    public_blurb: str(record.public_blurb),
    show_in_public_profile: record.show_in_public_profile === true,
    kpis: asRecord(record.kpis),
    blueprintId,
    drivers: toDrivers(creationContext?.drivers),
    workspaceConfigSeed: null,
    // The glyph the org picked, kept in workspace_config because
    // nonprofit_programs has no icon column. Absent means "follow the type".
    // The saved list wins; a program from before multi-category opens with its
    // one column value selected rather than with nothing.
    categories: Array.isArray(workspaceConfig?.categories)
      ? (workspaceConfig.categories as unknown[]).filter(
          (c): c is string => typeof c === 'string' && c.trim() !== '',
        )
      : typeof record.category === 'string' && record.category.trim() !== ''
        ? [record.category]
        : [],
    iconId: typeof workspaceConfig?.icon === 'string' ? workspaceConfig.icon : null,
    passthrough: Object.keys(passthrough).length > 0 ? passthrough : null,
  };
}
