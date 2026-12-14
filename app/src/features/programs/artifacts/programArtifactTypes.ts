/**
 * Closed catalog of program artifact types (~15) + section templates.
 */

export const PROGRAM_ARTIFACT_TYPES = [
  'program_page',
  'theory_of_change',
  'budget',
  'grant_proposal',
  'grant_report',
  'beneficiary_roster',
  'delivery_plan',
  'partner_mou',
  'outcomes_scorecard',
  'me_plan',
  'impact_report',
  'donor_update',
  'board_report',
  'campaign_copy',
  'custom_document',
] as const;

export type ProgramArtifactType = (typeof PROGRAM_ARTIFACT_TYPES)[number];

export type ProgramArtifactLifecycle =
  'draft' | 'in_review' | 'approved' | 'published' | 'archived';

export type ProgramArtifactVisibility = 'internal' | 'funder' | 'public';

export type ProgramArtifactSection = {
  id: string;
  heading: string;
  bodyMarkdown: string;
};

export type ProgramArtifactContent = {
  sections: ProgramArtifactSection[];
  structured?: Record<string, unknown>;
};

export type ProgramArtifactRecord = {
  id: string;
  nonprofit_id: string;
  program_id: string;
  artifact_type: ProgramArtifactType;
  lifecycle_state: ProgramArtifactLifecycle;
  visibility: ProgramArtifactVisibility;
  title: string;
  content: ProgramArtifactContent;
  spine_revision_at_create: number;
  stale: boolean;
  version: number;
  parent_artifact_id?: string | null;
  assigned_to?: string | null;
  assigned_role?: 'drafter' | 'approver' | 'viewer' | null;
  published_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export const PHASE1_ARTIFACT_TYPES: ProgramArtifactType[] = ['program_page', 'donor_update'];

export const PHASE2_ARTIFACT_TYPES: ProgramArtifactType[] = [
  'grant_report',
  'impact_report',
  'outcomes_scorecard',
];

const PUBLISHABLE_TYPES = new Set<ProgramArtifactType>([
  'program_page',
  'donor_update',
  'impact_report',
  'campaign_copy',
]);

/** PII — never publish or export externally */
export const INTERNAL_ONLY_ARTIFACT_TYPES = new Set<ProgramArtifactType>(['beneficiary_roster']);

export function isArtifactTypePublishable(type: ProgramArtifactType): boolean {
  return PUBLISHABLE_TYPES.has(type) && !INTERNAL_ONLY_ARTIFACT_TYPES.has(type);
}

export function artifactTypeLabel(type: ProgramArtifactType): string {
  const labels: Record<ProgramArtifactType, string> = {
    program_page: 'Public program page',
    theory_of_change: 'Theory of change',
    budget: 'Budget',
    grant_proposal: 'Grant proposal / LOI',
    grant_report: 'Grant report',
    beneficiary_roster: 'Beneficiary roster',
    delivery_plan: 'Delivery plan / SOP',
    partner_mou: 'Partner MOU',
    outcomes_scorecard: 'Outcomes & KPI scorecard',
    me_plan: 'M&E plan',
    impact_report: 'Impact report',
    donor_update: 'Donor update',
    board_report: 'Board report',
    campaign_copy: 'Campaign copy',
    custom_document: 'Custom document',
  };
  return labels[type] ?? type;
}

export function defaultSectionsForArtifactType(
  type: ProgramArtifactType,
  programName: string,
): ProgramArtifactSection[] {
  const templates: Partial<Record<ProgramArtifactType, ProgramArtifactSection[]>> = {
    program_page: [
      { id: 'overview', heading: 'Overview', bodyMarkdown: `## ${programName}\n\n` },
      { id: 'impact', heading: 'Impact at a glance', bodyMarkdown: '' },
      { id: 'get_involved', heading: 'Get involved', bodyMarkdown: '' },
    ],
    donor_update: [
      { id: 'headline', heading: 'Update headline', bodyMarkdown: '' },
      { id: 'progress', heading: 'Progress this period', bodyMarkdown: '' },
      { id: 'impact_story', heading: 'Impact story', bodyMarkdown: '' },
      { id: 'ask', heading: 'What comes next', bodyMarkdown: '' },
    ],
    grant_report: [
      { id: 'executive_summary', heading: 'Executive summary', bodyMarkdown: '' },
      { id: 'activities', heading: 'Activities completed', bodyMarkdown: '' },
      { id: 'outcomes', heading: 'Outcomes & metrics', bodyMarkdown: '' },
      { id: 'budget', heading: 'Budget summary', bodyMarkdown: '' },
    ],
    impact_report: [
      { id: 'summary', heading: 'Impact summary', bodyMarkdown: '' },
      { id: 'outcomes', heading: 'Outcomes achieved', bodyMarkdown: '' },
      { id: 'stories', heading: 'Stories from the field', bodyMarkdown: '' },
    ],
    outcomes_scorecard: [{ id: 'scorecard', heading: 'KPI scorecard', bodyMarkdown: '' }],
    board_report: [
      { id: 'highlights', heading: 'Highlights', bodyMarkdown: '' },
      { id: 'financials', heading: 'Financial snapshot', bodyMarkdown: '' },
      { id: 'risks', heading: 'Risks & mitigations', bodyMarkdown: '' },
    ],
    custom_document: [{ id: 'body', heading: 'Document', bodyMarkdown: '' }],
  };
  return templates[type] ?? [{ id: 'body', heading: 'Content', bodyMarkdown: '' }];
}

export function lifecycleLabel(state: ProgramArtifactLifecycle): string {
  const map: Record<ProgramArtifactLifecycle, string> = {
    draft: 'Draft',
    in_review: 'In review',
    approved: 'Approved',
    published: 'Published',
    archived: 'Archived',
  };
  return map[state] ?? state;
}
