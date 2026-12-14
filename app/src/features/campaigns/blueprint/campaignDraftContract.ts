/**
 * The Campaign draft-payload contract.
 *
 * PURE TS: no React, no @api, no browser globals. Same rules as the Program and
 * Volunteer contracts.
 *
 * WHAT IT EMITS. `toSaveData` returns the camelCase shape `handleSaveCampaign`
 * already consumes, not raw columns. That save path owns permissions, the
 * plan-limit branch, the `campaign_needs` sync and the toasts, and rewriting it
 * to take columns would put all of that at risk for no gain. The contract's job
 * here is to validate the whole record once, before the write, in place of the
 * wizard's per-step `canProceed`.
 *
 * Provenance is carried properly: `campaigns.creation_context` is a real jsonb
 * column, so unlike volunteer opportunities this record type can record why it
 * was made without a migration.
 */
import {
  asRecord,
  defineDraftContract,
  isoDateOrNull,
  nonNegativeNumber,
  oneOf,
  PROVENANCE_DRIVERS,
  requireNonEmpty,
} from '@features/creation-studio';
import type {
  CreationContext,
  DraftContract,
  DraftValidationIssue,
  ProvenanceDriver,
} from '@features/creation-studio';

/**
 * Closed campaign-type taxonomy, matching the ids `CAMPAIGN_TYPES` renders.
 * Declared here rather than imported because that module carries emoji and
 * colour presentation data, and a contract should not depend on chrome.
 */
export const CAMPAIGN_TYPE_OPTIONS = [
  'annual-fund',
  'program',
  'capital',
  'emergency',
  'event',
  'endowment',
  'equipment',
  'matching',
  'scholarship',
  'multi-year',
] as const;

export type CampaignType = (typeof CAMPAIGN_TYPE_OPTIONS)[number];

export const CAMPAIGN_STATUS_OPTIONS = ['planning', 'active', 'paused', 'completed'] as const;

export const CAMPAIGN_MODE_OPTIONS = ['fundraising', 'goal', 'initiative'] as const;

export type CampaignMode = (typeof CAMPAIGN_MODE_OPTIONS)[number];

export interface CampaignPhaseDraft {
  id: string;
  title: string;
  summary: string;
}

export const REPORTING_FREQUENCY_OPTIONS = ['weekly', 'monthly', 'quarterly'] as const;

/**
 * One thing the money buys. Structurally identical to the editor's
 * `CampaignLineItem` on purpose, so the draft can be handed to `StepLineItems`
 * without a cast at the boundary; restated here rather than imported because a
 * pure contract must not depend on a module that pulls in lucide icons.
 */
export interface CampaignLineItemDraft {
  id: string;
  name: string;
  description: string;
  unitCost: string | number;
  quantity: string | number;
  category: string;
  categoryOther: string;
  priority: string;
}

export interface CampaignDraftPayload {
  /** Present only when editing an existing campaign. */
  id: string | null;
  name: string;
  campaignType: string;
  /** Whether this is a fundraising appeal, an operational goal, or a multi-stage initiative with both. */
  campaignMode: CampaignMode;
  /** Shareable giving link when fundraising is enabled (hosted or external). */
  fundraisingLink: string | null;
  /** Starter phases for multi-stage goals and initiatives. */
  phases: CampaignPhaseDraft[];
  /** Human-readable provenance note when seeded from a past campaign or drafted by Phil. */
  draftProvenance: string | null;
  /** What the team needs to know. */
  description: string | null;
  /** What a donor reads. Distinct from `description`, which is internal. */
  impactStatement: string | null;
  targetAudience: string | null;
  goal: number | null;
  startDate: string | null;
  endDate: string | null;
  status: string;
  /** The program this campaign funds, when it funds one. */
  programId: string | null;
  lineItems: CampaignLineItemDraft[];
  campaignManager: string | null;
  teamAssignments: unknown[];
  reportingFrequency: string;
  reportingRecipients: unknown[];
  showOnMap: boolean;
  mapDescription: string | null;
  drivers: ProvenanceDriver[];
  /**
   * Edit-only: everything the sheet does not expose (the checklist, milestone
   * reports, donation tiers, launch readiness), round-tripped so an edit never
   * drops what another surface set.
   */
  passthrough: Record<string, unknown> | null;
}

function emptyCampaignDraft(): CampaignDraftPayload {
  return {
    id: null,
    name: '',
    campaignType: 'annual-fund',
    campaignMode: 'fundraising',
    fundraisingLink: null,
    phases: [],
    draftProvenance: null,
    description: null,
    impactStatement: null,
    targetAudience: null,
    goal: null,
    startDate: null,
    endDate: null,
    status: 'planning',
    programId: null,
    lineItems: [],
    campaignManager: null,
    teamAssignments: [],
    reportingFrequency: 'monthly',
    reportingRecipients: [],
    showOnMap: false,
    mapDescription: null,
    drivers: [],
    passthrough: null,
  };
}

function toStringOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** Keep numbers as-is (including negatives / NaN) so `check` can flag them. */
function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return value;
  // Currency arrives typed, so strip the separators a person actually enters.
  const parsed = Number.parseFloat(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isNaN(parsed) ? null : parsed;
}

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function toLineItems(value: unknown): CampaignLineItemDraft[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((raw) => asRecord(raw))
    .filter((row): row is Record<string, unknown> => row !== null)
    .map((row, index) => ({
      // The editor keys rows by id and cannot render one without it; a row that
      // has not reached `campaign_needs` yet gets a local one.
      id: toStringOrNull(row.id) ?? `draft-${index}`,
      name: typeof row.name === 'string' ? row.name : '',
      description: typeof row.description === 'string' ? row.description : '',
      unitCost: row.unitCost === null || row.unitCost === undefined ? '' : String(row.unitCost),
      quantity: typeof row.quantity === 'number' && row.quantity > 0 ? row.quantity : 1,
      category: typeof row.category === 'string' && row.category !== '' ? row.category : 'other',
      categoryOther: typeof row.categoryOther === 'string' ? row.categoryOther : '',
      priority: typeof row.priority === 'string' && row.priority !== '' ? row.priority : 'normal',
    }));
}

function toDrivers(value: unknown): ProvenanceDriver[] {
  if (!Array.isArray(value)) return [];
  const allowed = PROVENANCE_DRIVERS as readonly string[];
  return value.filter((d): d is ProvenanceDriver => typeof d === 'string' && allowed.includes(d));
}

function toPhases(value: unknown): CampaignPhaseDraft[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((raw) => asRecord(raw))
    .filter((row): row is Record<string, unknown> => row !== null)
    .map((row, index) => ({
      id: toStringOrNull(row.id) ?? `phase-${index + 1}`,
      title: typeof row.title === 'string' ? row.title : '',
      summary: typeof row.summary === 'string' ? row.summary : '',
    }))
    .filter((phase) => phase.title.trim() !== '' || phase.summary.trim() !== '');
}

function toCampaignMode(value: unknown): CampaignMode {
  if (value === 'fundraising' || value === 'goal' || value === 'initiative') return value;
  return 'fundraising';
}

function parseCampaignDraft(candidate: Record<string, unknown>): CampaignDraftPayload {
  const empty = emptyCampaignDraft();
  const typeRaw = typeof candidate.campaignType === 'string' ? candidate.campaignType.trim() : '';
  const statusRaw = typeof candidate.status === 'string' ? candidate.status.trim() : '';
  const freqRaw =
    typeof candidate.reportingFrequency === 'string' ? candidate.reportingFrequency.trim() : '';
  return {
    id: toStringOrNull(candidate.id),
    name: typeof candidate.name === 'string' ? candidate.name : '',
    // Keep an unknown type as-is so `check` can reject it.
    campaignType: typeRaw === '' ? empty.campaignType : typeRaw,
    campaignMode: toCampaignMode(candidate.campaignMode),
    fundraisingLink: toStringOrNull(candidate.fundraisingLink),
    phases: toPhases(candidate.phases),
    draftProvenance: toStringOrNull(candidate.draftProvenance),
    description: toStringOrNull(candidate.description),
    impactStatement: toStringOrNull(candidate.impactStatement),
    targetAudience: toStringOrNull(candidate.targetAudience),
    goal: toNumberOrNull(candidate.goal),
    startDate: toStringOrNull(candidate.startDate),
    endDate: toStringOrNull(candidate.endDate),
    status: statusRaw === '' ? empty.status : statusRaw,
    programId: toStringOrNull(candidate.programId),
    lineItems: toLineItems(candidate.lineItems),
    campaignManager: toStringOrNull(candidate.campaignManager),
    teamAssignments: toArray(candidate.teamAssignments),
    reportingFrequency: freqRaw === '' ? empty.reportingFrequency : freqRaw,
    reportingRecipients: toArray(candidate.reportingRecipients),
    showOnMap: candidate.showOnMap === true,
    mapDescription: toStringOrNull(candidate.mapDescription),
    drivers: toDrivers(candidate.drivers),
    passthrough: asRecord(candidate.passthrough),
  };
}

/** The end cannot land before the start. */
function endNotBeforeStart(draft: CampaignDraftPayload): DraftValidationIssue | null {
  if (draft.startDate === null || draft.endDate === null) return null;
  if (Date.parse(draft.endDate) >= Date.parse(draft.startDate)) return null;
  return { field: 'endDate', message: 'The end is before the start.' };
}

/**
 * A campaign on the public map is asking a stranger for money, so it has to say
 * what for. Only enforced when the toggle is on: a private campaign owes
 * nobody a blurb.
 */
function publicCampaignSaysWhy(draft: CampaignDraftPayload): DraftValidationIssue | null {
  if (!draft.showOnMap) return null;
  if (draft.mapDescription !== null || draft.impactStatement !== null) return null;
  return {
    field: 'mapDescription',
    message: 'A campaign on the public map needs a line a stranger can read.',
  };
}

/** Every line item that exists must at least be named. */
function lineItemsNamed(draft: CampaignDraftPayload): DraftValidationIssue | null {
  const unnamed = draft.lineItems.findIndex((item) => item.name.trim() === '');
  if (unnamed === -1) return null;
  return { field: 'lineItems', message: 'Every item you list needs a name.' };
}

function checkCampaignDraft(draft: CampaignDraftPayload): Array<DraftValidationIssue | null> {
  return [
    requireNonEmpty('name', draft.name, 'Campaign name'),
    oneOf('campaignType', draft.campaignType, CAMPAIGN_TYPE_OPTIONS, 'Campaign type'),
    oneOf('status', draft.status, CAMPAIGN_STATUS_OPTIONS, 'Status'),
    oneOf(
      'reportingFrequency',
      draft.reportingFrequency,
      REPORTING_FREQUENCY_OPTIONS,
      'Reporting frequency',
    ),
    nonNegativeNumber('goal', draft.goal, 'Goal'),
    isoDateOrNull('startDate', draft.startDate, 'Start date'),
    isoDateOrNull('endDate', draft.endDate, 'End date'),
    endNotBeforeStart(draft),
    publicCampaignSaysWhy(draft),
    lineItemsNamed(draft),
  ];
}

export const CAMPAIGN_DRAFT_CONTRACT: DraftContract<CampaignDraftPayload> =
  defineDraftContract<CampaignDraftPayload>({
    recordType: 'campaign',
    empty: emptyCampaignDraft,
    parse: parseCampaignDraft,
    check: checkCampaignDraft,
  });

function buildCreationContext(draft: CampaignDraftPayload): CreationContext {
  return { drivers: draft.drivers, blueprintId: null, source: 'blueprint_sheet' };
}

/**
 * The payload `handleSaveCampaign` consumes. Untouched surfaces (the checklist,
 * milestone reports, donation tiers, launch readiness) come back off the
 * passthrough, so saving from the sheet never clears what the quiet-phase
 * dashboard or the case builder set.
 */
export function toSaveData(draft: CampaignDraftPayload): Record<string, unknown> {
  const pass = draft.passthrough ?? {};
  return {
    id: draft.id,
    name: draft.name.trim(),
    campaignType: draft.campaignType,
    description: draft.description,
    impactStatement: draft.impactStatement,
    targetAudience: draft.targetAudience,
    goal: draft.goal,
    startDate: draft.startDate,
    endDate: draft.endDate,
    status: draft.status,
    programId: draft.programId,
    lineItems: draft.lineItems,
    campaignManager: draft.campaignManager,
    teamAssignments: draft.teamAssignments,
    reportingFrequency: draft.reportingFrequency,
    reportingRecipients: draft.reportingRecipients,
    showOnMap: draft.showOnMap,
    mapDescription: draft.mapDescription,
    creationContext: buildCreationContext(draft),
    // Set elsewhere, preserved here.
    checklist: pass.checklist ?? [],
    checklistProgress: pass.checklist_progress ?? 0,
    milestoneReports: pass.milestone_reports ?? [],
    donationTiers: pass.donation_tiers ?? [],
    readyToLaunch: pass.ready_to_launch ?? false,
  };
}

/** Read an existing campaign row back into a draft the sheet can edit. */
export function campaignRecordToDraft(record: Record<string, unknown>): CampaignDraftPayload {
  const source = asRecord(record) ?? {};
  const context = asRecord(source.creation_context);
  return parseCampaignDraft({
    id: source.id,
    name: source.name,
    campaignType: source.campaign_type,
    description: source.description,
    impactStatement: source.impact_statement,
    targetAudience: source.target_audience,
    goal: source.goal,
    startDate: source.start_date,
    endDate: source.end_date,
    status: source.status,
    programId: source.program_id,
    campaignManager: source.campaign_manager_id,
    teamAssignments: source.team_assignments,
    reportingFrequency: source.reporting_frequency,
    reportingRecipients: source.reporting_recipients,
    showOnMap: source.show_on_map,
    mapDescription: source.map_description,
    drivers: context?.drivers,
    // Line items live in `campaign_needs` and are loaded separately by the
    // sheet, so they are deliberately not read from the row here.
    lineItems: [],
    passthrough: source,
  });
}
