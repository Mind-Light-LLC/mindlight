/**
 * The Program draft-payload contract.
 *
 * PURE TS: no React, no @api, no browser globals. The Phil staged-creation
 * companion spec mirrors this shape verbatim into the Edge `_shared` layer, so
 * the only thing an Edge copy has to change is the import line. Validators and
 * the five-driver provenance vocabulary come from the (pure) creation-studio
 * kit via its barrel.
 */
import {
  asRecord,
  defineDraftContract,
  isoDateOrNull,
  nonNegativeNumber,
  oneOf,
  requireNonEmpty,
} from './contractHelpers.ts';
import { PROVENANCE_DRIVERS } from './types.ts';
import type {
  CreationContext,
  DraftContract,
  DraftValidationIssue,
  ProvenanceDriver,
} from './types.ts';

/**
 * Closed program category taxonomy. Mirrors the wizard's category set (see
 * `programCategoryGlyph`); the sheet's chip taxonomy may add the org's existing
 * categories on top, but the contract validates against this canonical set.
 */
export const PROGRAM_CATEGORY_OPTIONS = [
  'education',
  'health',
  'community',
  'environment',
  'arts',
  'food',
  'housing',
  'advocacy',
  'youth',
  'workforce',
  'other',
] as const;

export type ProgramCategory = (typeof PROGRAM_CATEGORY_OPTIONS)[number];

export const PROGRAM_CATEGORY_LABELS: Record<ProgramCategory, string> = {
  education: 'Education',
  health: 'Health',
  community: 'Community',
  environment: 'Environment',
  arts: 'Arts',
  food: 'Food security',
  housing: 'Housing',
  advocacy: 'Advocacy',
  youth: 'Youth',
  workforce: 'Workforce',
  other: 'Other',
};

export interface ProgramDraftPayload {
  name: string;
  description: string | null;
  /**
   * The primary category. Stays a single value because 36 places read it: the
   * card glyph, the cover fallback, the public profile, every filter. It is
   * always `categories[0]`, never set independently.
   */
  category: string | null;
  /**
   * Every category the program is, in the order they were chosen. A program is
   * routinely more than one thing (an after-school meals program is food AND
   * youth AND education) and being made to pick one made the record wrong in
   * whichever direction you picked. Kept in `workspace_config.categories`,
   * because `nonprofit_programs` has one `category` column and adding an array
   * one is a migration the schema-truth rule gates behind a live attestation.
   */
  categories: string[];
  budget: number | null;
  frequency: string | null;
  start_date: string | null;
  staff_count: number | null;
  beneficiaries_served: number | null;
  location: string | null;
  /** nonprofit_team.id values. WHO works on this program. */
  assigned_staff: string[];
  /** nonprofit_team.id of the single point of contact. May be null. */
  lead_team_member_id: string | null;
  status: string;
  color: string | null;
  kpis: Record<string, unknown> | null;
  blueprintId: string | null;
  drivers: ProvenanceDriver[];
  /**
   * The program's cover photograph. The column has existed for months and the
   * card and workspace hero both render it; the only uploader lived in
   * `ProgramWizard`, which is mounted nowhere, so no program created through
   * the sheet has ever had one.
   */
  cover_image_url: string | null;
  /**
   * What a stranger reads. Distinct from `description`, which is what the team
   * needs to know: the public profile falls back to `description` when this is
   * empty, which is how internal notes reach a public page.
   */
  public_blurb: string | null;
  /** Whether this program appears on the public profile and the giving map. */
  show_in_public_profile: boolean;
  /**
   * The glyph the org picked, as a `programIconCatalog` id. `null` means "use
   * whatever the name and category imply", which is the default and stays the
   * default: most orgs never touch it. Stored inside `workspace_config` because
   * `nonprofit_programs` has no icon column and inventing one is a migration.
   */
  iconId: string | null;
  /** Template surface seed from `buildTemplateSeed`, merged into workspace_config on save. */
  workspaceConfigSeed: Record<string, unknown> | null;
  /**
   * Edit-only: columns the sheet does not expose (campaign_id, kpis, and the
   * full existing workspace_config), round-tripped so edits never drop data.
   * `cover_image_url` left this blob when the sheet gained an uploader, and
   * `assigned_staff` left it when the sheet gained a picker; `parse` still
   * reads both from here so an in-flight draft is not lost.
   */
  passthrough: Record<string, unknown> | null;
}

function emptyProgramDraft(): ProgramDraftPayload {
  return {
    name: '',
    description: null,
    category: null,
    categories: [],
    budget: null,
    frequency: null,
    start_date: null,
    staff_count: null,
    beneficiaries_served: null,
    location: null,
    assigned_staff: [],
    lead_team_member_id: null,
    status: 'planning',
    color: null,
    kpis: null,
    blueprintId: null,
    drivers: [],
    cover_image_url: null,
    public_blurb: null,
    show_in_public_profile: false,
    iconId: null,
    workspaceConfigSeed: null,
    passthrough: null,
  };
}

function toStringOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** Keep numbers as-is (including negatives / NaN) so `check` can flag them; parse numeric strings. */
function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return value;
  const parsed = Number.parseFloat(String(value));
  return Number.isNaN(parsed) ? null : parsed;
}

/** Assignment ids, from the typed field or the legacy passthrough blob. */
/** Category ids, de-duplicated, order preserved. A bare string is a list of one. */
function toCategoryList(value: unknown): string[] {
  const raw = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (trimmed === '' || out.includes(trimmed)) continue;
    out.push(trimmed);
  }
  return out;
}

/** The first list that has anything in it; empty when none do. */
function firstNonEmpty(...lists: string[][]): string[] {
  for (const list of lists) {
    if (list.length > 0) return list;
  }
  return [];
}

function toIdArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function toDrivers(value: unknown): ProvenanceDriver[] {
  if (!Array.isArray(value)) return [];
  const allowed = PROVENANCE_DRIVERS as readonly string[];
  return value.filter((d): d is ProvenanceDriver => typeof d === 'string' && allowed.includes(d));
}

function parseProgramDraft(candidate: Record<string, unknown>): ProgramDraftPayload {
  const statusRaw = typeof candidate.status === 'string' ? candidate.status.trim() : '';
  const seed = asRecord(candidate.workspaceConfigSeed);
  // Read the list from the draft, then the saved config, then fall back to the
  // single column, so a program created before this existed opens with its one
  // category selected rather than with none.
  //
  // Each step falls through on EMPTY, not just on absent. `??` alone was wrong:
  // every draft spreads `empty()`, which carries `categories: []`, and an empty
  // array is not nullish, so a candidate that set only `category` resolved to no
  // categories at all and its value was silently dropped.
  const categories = firstNonEmpty(
    toCategoryList(candidate.categories),
    toCategoryList(asRecord(asRecord(candidate.passthrough)?.workspace_config)?.categories),
    toCategoryList(candidate.category),
  );
  const pass = asRecord(candidate.passthrough);
  const kpis = asRecord(candidate.kpis);
  return {
    name: typeof candidate.name === 'string' ? candidate.name : '',
    description: toStringOrNull(candidate.description),
    // The primary IS the first of the list; it is never chosen separately.
    // Keep an unknown value as-is so `check` can reject it.
    category: categories[0] ?? null,
    categories,
    budget: toNumberOrNull(candidate.budget),
    frequency: toStringOrNull(candidate.frequency),
    start_date: toStringOrNull(candidate.start_date),
    staff_count: toNumberOrNull(candidate.staff_count),
    beneficiaries_served: toNumberOrNull(candidate.beneficiaries_served),
    location: toStringOrNull(candidate.location),
    // `pass` is null whenever no passthrough was sent (every non-edit caller),
    // so the legacy fallback must optional-chain or `parse` throws on any
    // candidate that omits assigned_staff. Found by the Edge mirror's strict
    // check; the sheet never hit it because its drafts always spread `empty()`.
    assigned_staff: toIdArray(candidate.assigned_staff ?? pass?.assigned_staff),
    lead_team_member_id: toStringOrNull(candidate.lead_team_member_id),
    status: statusRaw === '' ? 'planning' : statusRaw,
    color: toStringOrNull(candidate.color),
    kpis,
    blueprintId: toStringOrNull(candidate.blueprintId),
    drivers: toDrivers(candidate.drivers),
    // Reads the passthrough too, so a draft parsed from an existing record
    // keeps the cover it already had rather than clearing it on save.
    cover_image_url: toStringOrNull(candidate.cover_image_url ?? pass?.cover_image_url),
    public_blurb: toStringOrNull(candidate.public_blurb),
    show_in_public_profile: candidate.show_in_public_profile === true,
    // Reads the passthrough too, so editing a program keeps the glyph it was
    // given rather than silently reverting it to the inferred one on save.
    iconId: toStringOrNull(candidate.iconId ?? asRecord(pass?.workspace_config)?.icon),
    workspaceConfigSeed: seed,
    passthrough: pass,
  };
}

function checkProgramDraft(draft: ProgramDraftPayload): Array<DraftValidationIssue | null> {
  return [
    requireNonEmpty('name', draft.name, 'Program name'),
    nonNegativeNumber('budget', draft.budget, 'Budget'),
    nonNegativeNumber('staff_count', draft.staff_count, 'Staff count'),
    nonNegativeNumber('beneficiaries_served', draft.beneficiaries_served, 'Beneficiaries served'),
    isoDateOrNull('start_date', draft.start_date, 'Start date'),
    // Every chosen category must be real, not just the primary.
    ...draft.categories.map((value) =>
      oneOf('categories', value, PROGRAM_CATEGORY_OPTIONS, 'Category'),
    ),
  ];
}

export const PROGRAM_DRAFT_CONTRACT: DraftContract<ProgramDraftPayload> =
  defineDraftContract<ProgramDraftPayload>({
    recordType: 'program',
    empty: emptyProgramDraft,
    parse: parseProgramDraft,
    check: checkProgramDraft,
  });

function buildCreationContext(draft: ProgramDraftPayload): CreationContext {
  return {
    drivers: draft.drivers,
    blueprintId: draft.blueprintId,
    source: 'blueprint_sheet',
  };
}

/**
 * Create payload: only the columns the Edge `create` whitelist accepts, with
 * provenance nested inside `workspace_config` (Programs needs no schema change).
 */
export function toCreateData(draft: ProgramDraftPayload): Record<string, unknown> {
  return {
    name: draft.name,
    description: draft.description,
    category: draft.category,
    budget: draft.budget,
    frequency: draft.frequency,
    start_date: draft.start_date,
    beneficiaries_served: draft.beneficiaries_served,
    location: draft.location,
    assigned_staff: draft.assigned_staff,
    // The first person assigned IS the contact. The sheet stopped asking twice
    // for what is one answer; an explicit lead set elsewhere still wins.
    lead_team_member_id: draft.lead_team_member_id ?? draft.assigned_staff[0] ?? null,
    // The roster is the truth: a typed count cannot outrank people you named.
    staff_count: draft.assigned_staff.length || draft.staff_count,
    status: draft.status,
    color: draft.color,
    kpis: draft.kpis,
    cover_image_url: draft.cover_image_url,
    public_blurb: draft.public_blurb,
    show_in_public_profile: draft.show_in_public_profile,
    workspace_config: {
      ...(draft.workspaceConfigSeed ?? {}),
      creation_context: buildCreationContext(draft),
      icon: draft.iconId,
      categories: draft.categories,
    },
  };
}

/**
 * Update payload: edited typed fields merged over the untouched passthrough
 * columns. Emits only real `nonprofit_programs` columns (the Edge `update` has
 * no whitelist), preserves existing `workspace_config` keys, and sets only
 * `creation_context` inside it.
 */
export function toUpdateData(draft: ProgramDraftPayload): Record<string, unknown> {
  const pass = draft.passthrough ?? {};
  const existingWorkspaceConfig = asRecord(pass.workspace_config) ?? {};
  const workspace_config = {
    ...existingWorkspaceConfig,
    ...(draft.workspaceConfigSeed ?? {}),
    creation_context: buildCreationContext(draft),
    icon: draft.iconId,
    categories: draft.categories,
  };

  const out: Record<string, unknown> = {
    name: draft.name,
    description: draft.description,
    category: draft.category,
    budget: draft.budget,
    frequency: draft.frequency,
    start_date: draft.start_date,
    staff_count: draft.assigned_staff.length || draft.staff_count,
    beneficiaries_served: draft.beneficiaries_served,
    location: draft.location,
    assigned_staff: draft.assigned_staff,
    lead_team_member_id: draft.lead_team_member_id ?? draft.assigned_staff[0] ?? null,
    status: draft.status,
    color: draft.color,
    kpis: draft.kpis ?? (pass.kpis as Record<string, unknown> | null | undefined) ?? null,
    cover_image_url: draft.cover_image_url,
    public_blurb: draft.public_blurb,
    show_in_public_profile: draft.show_in_public_profile,
    workspace_config,
  };

  if ('campaign_id' in pass) out.campaign_id = pass.campaign_id;

  return out;
}
