/** Stored under `workspace_config.program_spec_v1` — wizard-captured program workflow sketch. */
export type ProgramSpecV1 = {
  problem_statement?: string;
  population_served?: string;
  eligibility?: string;
  geography_service_area?: string;
  delivery_phases?: string[];
  activities_summary?: string;
  key_handoffs?: string;
  recurring_cadence_notes?: string;
};

export type WizardMilestoneRow = {
  title: string;
  targetDate: string;
  notes: string;
};

export type WizardKpiRow = {
  metricLabel: string;
  targetValue: string;
  baselineDate: string;
  targetDate: string;
};

export type PhilWorkspaceHintsShape = {
  suggestedTabIds: string[];
  milestones: Array<{ title: string; targetDate?: string | null; notes?: string | null }>;
  glossaryTerms: Array<{ term: string; definition: string }>;
  programSpecVersion?: number;
};
