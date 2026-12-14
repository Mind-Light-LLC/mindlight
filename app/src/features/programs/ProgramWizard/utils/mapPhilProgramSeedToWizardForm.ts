import { INITIAL_FORM } from '../components/constants';

export type PhilSeededWizardForm = typeof INITIAL_FORM & {
  campaign_id?: string | null;
};

/**
 * Normalize Phil envelope `programDraft` / wizard `seedProgram` into ProgramWizard initial form shape.
 */
export function mapPhilProgramSeedToWizardForm(
  seed: Record<string, unknown>,
): PhilSeededWizardForm {
  const spec =
    seed.programSpec && typeof seed.programSpec === 'object' && !Array.isArray(seed.programSpec)
      ? (seed.programSpec as Record<string, unknown>)
      : {};

  const name =
    typeof seed.name === 'string'
      ? seed.name.trim()
      : typeof spec.name === 'string'
        ? spec.name.trim()
        : '';

  const descriptionParts = [
    typeof seed.description === 'string' ? seed.description : '',
    typeof seed.missionAlignment === 'string' ? seed.missionAlignment : '',
    typeof seed.targetImpact === 'string' ? seed.targetImpact : '',
    typeof spec.description === 'string' ? String(spec.description) : '',
    typeof spec.missionAlignment === 'string' ? String(spec.missionAlignment) : '',
  ].filter((s) => String(s).trim().length > 0);

  const hints =
    typeof spec.workspaceHints === 'object' &&
    spec.workspaceHints !== null &&
    !Array.isArray(spec.workspaceHints)
      ? (spec.workspaceHints as {
          suggestedTabIds?: unknown;
          milestones?: unknown;
          glossaryTerms?: unknown;
        })
      : null;

  const milestones = Array.isArray(hints?.milestones)
    ? hints!.milestones
        .slice(0, 24)
        .map((m) => {
          if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
          const row = m as Record<string, unknown>;
          const title = typeof row.title === 'string' ? row.title : '';
          if (!title.trim()) return null;
          return {
            title: title.trim(),
            targetDate: typeof row.targetDate === 'string' ? row.targetDate : null,
            notes: typeof row.notes === 'string' ? row.notes : null,
          };
        })
        .filter(Boolean)
    : [];

  const glossaryTerms = Array.isArray(hints?.glossaryTerms)
    ? hints!.glossaryTerms
        .slice(0, 24)
        .map((g) => {
          if (!g || typeof g !== 'object' || Array.isArray(g)) return null;
          const row = g as Record<string, unknown>;
          const term = typeof row.term === 'string' ? row.term.trim() : '';
          const definition = typeof row.definition === 'string' ? row.definition.trim() : '';
          if (!term || !definition) return null;
          return { term, definition };
        })
        .filter(Boolean)
    : [];

  const tabs = Array.isArray(hints?.suggestedTabIds)
    ? hints!.suggestedTabIds
        .map((id) => (typeof id === 'string' ? id.trim().split(':')[0] : ''))
        .filter(Boolean)
    : [];

  const budget =
    typeof spec.budget === 'number' && Number.isFinite(spec.budget) ? String(spec.budget) : '';

  const str = (value: unknown, fallback = ''): string =>
    typeof value === 'string' ? value : fallback;

  const deliveryPhases = Array.isArray(spec.deliveryPhases)
    ? spec.deliveryPhases.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    : [];

  // Outcome targets arrive as {metric, target} (template bank + Phil drafts) and
  // become wizard KPI rows, so the Outcomes step opens pre-filled.
  const kpiRows = Array.isArray(spec.kpiTargets)
    ? spec.kpiTargets
        .map((row) => {
          if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
          const entry = row as Record<string, unknown>;
          const metricLabel = str(entry.metric).trim();
          if (!metricLabel) return null;
          return {
            metricLabel,
            targetValue: str(entry.target).trim(),
            baselineDate: '',
            targetDate: str(entry.targetDate).trim(),
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null)
        .slice(0, 24)
    : [];

  const status =
    typeof seed.status === 'string'
      ? seed.status
      : typeof spec.status === 'string'
        ? spec.status
        : INITIAL_FORM.status;

  const base: PhilSeededWizardForm = {
    ...INITIAL_FORM,
    name,
    description: descriptionParts.join('\n\n').trim(),
    status,
    category: typeof spec.category === 'string' ? spec.category : INITIAL_FORM.category,
    location: typeof spec.location === 'string' ? spec.location : INITIAL_FORM.location,
    frequency: typeof spec.frequency === 'string' ? spec.frequency : INITIAL_FORM.frequency,
    budget,
    beneficiaries_served: '',
    color: str(seed.color, INITIAL_FORM.color),
    problem_statement: str(spec.problemStatement),
    population_served: str(spec.populationServed),
    eligibility: str(spec.eligibility),
    geography_service_area: str(spec.geographyServiceArea),
    delivery_phases: deliveryPhases,
    activities_summary: str(spec.activitiesSummary),
    kpi_rows: kpiRows,
    staff_count:
      Array.isArray(seed.assigned_staff) && seed.assigned_staff.length > 0
        ? String(seed.assigned_staff.length)
        : '',
    start_date: typeof spec.startDate === 'string' ? spec.startDate : INITIAL_FORM.start_date,
    assigned_staff:
      Array.isArray(seed.assigned_staff) && seed.assigned_staff.every((x) => typeof x === 'string')
        ? (seed.assigned_staff as string[])
        : [],
    phil_workspace_hints:
      tabs.length > 0 || milestones.length > 0 || glossaryTerms.length > 0
        ? {
            suggestedTabIds: tabs,
            milestones: milestones as Array<{
              title: string;
              targetDate?: string | null;
              notes?: string | null;
            }>,
            glossaryTerms: glossaryTerms as Array<{ term: string; definition: string }>,
            programSpecVersion:
              typeof spec.programSpecVersion === 'number' ? spec.programSpecVersion : undefined,
          }
        : null,
  };

  base.milestone_rows = (
    milestones as Array<{ title: string; targetDate?: string | null; notes?: string | null }>
  ).map((m) => ({
    title: m.title,
    targetDate: typeof m.targetDate === 'string' ? m.targetDate : '',
    notes: typeof m.notes === 'string' ? m.notes : '',
  }));

  base.campaign_id =
    typeof seed.campaignId === 'string'
      ? seed.campaignId
      : typeof spec.campaignId === 'string'
        ? spec.campaignId
        : null;

  return base;
}
