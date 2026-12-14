/**
 * ProgramSpec v1: canonical dual-runtime contract for program builder
 * validation, wizard mapping, and nonprofit_programs persistence.
 */

export const PROGRAM_SPEC_VERSION = 1 as const;

/** Assignable dashboard tab roots. */
export const PROGRAM_WORKSPACE_TAB_ALLOWLIST = new Set([
  'phil',
  'team',
  'volunteers',
  'financials',
  'donors',
  'campaigns',
  'grants',
  'events',
  'programs',
  'marketing',
  'impact',
]);

export type ProgramWorkspaceHintsV1 = {
  suggestedTabIds: string[];
  milestones: Array<{ title: string; targetDate?: string | null; notes?: string | null }>;
  glossaryTerms: Array<{ term: string; definition: string }>;
};

export type ProgramSpecV1 = {
  programSpecVersion: typeof PROGRAM_SPEC_VERSION;
  name: string;
  description: string | null;
  status: string | null;
  missionAlignment: string | null;
  targetImpact: string | null;
  /** Annual or program-period budget hint (USD); may be null if unknown. */
  budget: number | null;
  category: string | null;
  location: string | null;
  frequency: string | null;
  startDate: string | null;
  campaignId: string | null;
  eventIds: string[];
  tags: string[];
  funderReference: string | null;
  workspaceHints: ProgramWorkspaceHintsV1;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID_RE.test(value.trim());

export function isProgramSpecUuid(value: unknown): value is string {
  return isUuid(value);
}

export const normalizeProgramTabs = (raw: unknown): { tabs: string[]; issues: string[] } => {
  const issues: string[] = [];
  if (!Array.isArray(raw)) return { tabs: [], issues };
  const tabs = raw
    .map((t) => (typeof t === 'string' ? t.trim().split(':')[0] : ''))
    .filter(Boolean);
  const filtered: string[] = [];
  const seen = new Set<string>();
  for (const id of tabs) {
    if (!PROGRAM_WORKSPACE_TAB_ALLOWLIST.has(id)) {
      issues.push(`Unknown workspace tab "${id}".`);
      continue;
    }
    if (!seen.has(id)) {
      seen.add(id);
      filtered.push(id);
    }
  }
  return { tabs: filtered, issues };
};

export function createEmptyWorkspaceHints(): ProgramWorkspaceHintsV1 {
  return {
    suggestedTabIds: ['programs', 'campaigns'],
    milestones: [],
    glossaryTerms: [],
  };
}

export function parseProgramSpecV1(raw: unknown): {
  ok: boolean;
  spec: ProgramSpecV1 | null;
  issues: string[];
} {
  const issues: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    issues.push('Program spec root must be an object.');
    return { ok: false, spec: null, issues };
  }
  const obj = raw as Record<string, unknown>;

  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name) issues.push('Program name is required.');

  const version = typeof obj.programSpecVersion === 'number' ? obj.programSpecVersion : null;
  if (version !== PROGRAM_SPEC_VERSION) {
    issues.push(`programSpecVersion must be ${PROGRAM_SPEC_VERSION}.`);
  }

  const { tabs, issues: tabIssues } = normalizeProgramTabs(obj.workspaceSuggestedTabIds);
  issues.push(...tabIssues);

  const milestonesRaw = Array.isArray(obj.milestones) ? obj.milestones : [];
  const milestones = milestonesRaw
    .slice(0, 24)
    .map((m) => {
      if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
      const mr = m as Record<string, unknown>;
      const title = typeof mr.title === 'string' ? mr.title.trim() : '';
      if (!title) return null;
      return {
        title,
        targetDate:
          mr.targetDate === null || mr.targetDate === undefined
            ? null
            : typeof mr.targetDate === 'string'
              ? mr.targetDate
              : null,
        notes:
          mr.notes === null || mr.notes === undefined
            ? null
            : typeof mr.notes === 'string'
              ? mr.notes
              : null,
      };
    })
    .filter(Boolean) as ProgramWorkspaceHintsV1['milestones'];

  const glossaryRaw = Array.isArray(obj.glossaryTerms) ? obj.glossaryTerms : [];
  const glossaryTerms = glossaryRaw
    .slice(0, 32)
    .map((g) => {
      if (!g || typeof g !== 'object' || Array.isArray(g)) return null;
      const gr = g as Record<string, unknown>;
      const term = typeof gr.term === 'string' ? gr.term.trim() : '';
      const definition = typeof gr.definition === 'string' ? gr.definition.trim() : '';
      if (!term || !definition) return null;
      return { term, definition };
    })
    .filter(Boolean) as ProgramWorkspaceHintsV1['glossaryTerms'];

  const campaignId =
    typeof obj.campaignId === 'string' && isUuid(obj.campaignId) ? obj.campaignId : null;
  const eventIds = Array.isArray(obj.eventIds)
    ? obj.eventIds.filter((id): id is string => typeof id === 'string' && isUuid(id)).slice(0, 50)
    : [];

  const budgetRaw = obj.budget;
  let budget: number | null = null;
  if (typeof budgetRaw === 'number' && Number.isFinite(budgetRaw) && budgetRaw >= 0) {
    budget = budgetRaw;
  } else if (typeof budgetRaw === 'string' && budgetRaw.trim()) {
    const n = Number.parseFloat(budgetRaw);
    if (!Number.isNaN(n) && n >= 0) budget = n;
  }

  const spec: ProgramSpecV1 = {
    programSpecVersion: PROGRAM_SPEC_VERSION,
    name,
    description: typeof obj.description === 'string' ? obj.description.trim() || null : null,
    status: typeof obj.status === 'string' ? obj.status.trim().toLowerCase() || null : null,
    missionAlignment:
      typeof obj.missionAlignment === 'string' ? obj.missionAlignment.trim() || null : null,
    targetImpact: typeof obj.targetImpact === 'string' ? obj.targetImpact.trim() || null : null,
    budget,
    category: typeof obj.category === 'string' ? obj.category.trim().toLowerCase() || null : null,
    location: typeof obj.location === 'string' ? obj.location.trim() || null : null,
    frequency: typeof obj.frequency === 'string' ? obj.frequency.trim() || null : null,
    startDate:
      typeof obj.startDate === 'string' && obj.startDate.trim() ? obj.startDate.trim() : null,
    campaignId,
    eventIds,
    tags: Array.isArray(obj.tags)
      ? obj.tags
          .map((t) => (typeof t === 'string' ? t.trim() : ''))
          .filter(Boolean)
          .slice(0, 16)
      : [],
    funderReference:
      typeof obj.funderReference === 'string' ? obj.funderReference.trim() || null : null,
    workspaceHints: {
      suggestedTabIds: tabs.length > 0 ? tabs : createEmptyWorkspaceHints().suggestedTabIds,
      milestones,
      glossaryTerms,
    },
  };

  /** Cross-reference campaign / events against workspace allowlists (caller supplies valid ID sets). */
  return {
    ok: issues.length === 0 && !!name && version === PROGRAM_SPEC_VERSION,
    spec,
    issues,
  };
}

export function coerceExtractionToProgramSpec(
  raw: Record<string, unknown>,
  opts: {
    validCampaignIds: Set<string>;
    validEventIds: Set<string>;
  },
): ProgramSpecV1 {
  const merged: Record<string, unknown> = {
    ...raw,
    programSpecVersion:
      typeof raw.programSpecVersion === 'number' ? raw.programSpecVersion : PROGRAM_SPEC_VERSION,
    workspaceSuggestedTabIds: raw.workspaceSuggestedTabIds ?? raw.suggestedDashboardTabIds,
  };

  const parsed = parseProgramSpecV1(merged);
  if (!parsed.spec) {
    throw new Error('Failed to build ProgramSpecV1 from object input.');
  }
  let spec = parsed.spec;
  let campaignId = spec.campaignId;
  if (campaignId && !opts.validCampaignIds.has(campaignId)) {
    campaignId = null;
  }
  const eventIds = spec.eventIds.filter((id) => opts.validEventIds.has(id));

  /** Backfill legacy extraction keys missed by strict parser. */
  if (!spec.name.trim() && typeof raw.name === 'string') {
    spec = { ...spec, name: raw.name.trim() };
  }

  return { ...spec, campaignId, eventIds };
}
