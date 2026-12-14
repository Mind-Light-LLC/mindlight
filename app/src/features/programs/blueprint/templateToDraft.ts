/**
 * Map a curated PROGRAM_TEMPLATES entry into a ProgramDraftPayload that
 * pre-fills the Blueprint sheet. Reuses `buildTemplateSeed` so the prebuilt
 * program surface and the program spec ride along in `workspaceConfigSeed` and
 * land in workspace_config on save. Every prefilled field stays editable in the
 * sheet. The template's outcome targets ride on `kpis` (the sheet does not
 * expose it, but the create payload sends the column and the spine derives
 * outcomes from it), so a cloned program is never diagnostically blank.
 */
import { buildTemplateSeed, type ProgramTemplate } from '../templates';
import type { ProgramDraftPayload } from './programDraftContract';

export function templateToDraft(template: ProgramTemplate): ProgramDraftPayload {
  const { workspaceConfig } = buildTemplateSeed(template);

  return {
    name: template.suggestedName,
    description: template.tagline,
    category: template.category,
    budget: null,
    frequency: template.frequency,
    start_date: null,
    staff_count: null,
    beneficiaries_served: null,
    location: null,
    // A template ships no people: staffing is always this org's own answer.
    assigned_staff: [],
    lead_team_member_id: null,
    status: 'planning',
    color: template.color,
    // A template ships no photograph, and publishing is never a side effect of
    // cloning one: the org decides that for itself.
    cover_image_url: null,
    public_blurb: null,
    show_in_public_profile: false,
    // The shape parseKpiRows reads: { targets: [{ metric, target }] }. Cloned
    // rows so later draft edits can never mutate the shared catalog entries.
    kpis: { targets: template.outcomes.map((outcome) => ({ ...outcome })) },
    blueprintId: template.id,
    drivers: [],
    workspaceConfigSeed: workspaceConfig,
    categories: template.category ? [template.category] : [],
    iconId: null,
    passthrough: null,
  };
}
