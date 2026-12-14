/**
 * QUERY KEY FACTORY
 *
 * Single source of truth for all TanStack Query keys.
 * Factory pattern ensures consistency across hooks and makes
 * cache invalidation predictable.
 *
 * Usage:
 *   queryKeys.grants.list(nonprofitId)   → ['grants', 'list', nonprofitId]
 *   queryKeys.grants.all()               → ['grants']
 *   queryClient.invalidateQueries({ queryKey: queryKeys.grants.all() })
 *
 * Hierarchy:
 *   Invalidating a parent key invalidates all children.
 *   e.g. invalidating ['grants'] also invalidates ['grants', 'list', '123']
 */

export const queryKeys = {
  // ═══════════════════════════════════════════════════════════
  // NONPROFITS (public map data)
  // ═══════════════════════════════════════════════════════════
  nonprofits: {
    all: () => ['nonprofits'],
    list: () => ['nonprofits', 'list'],
    detail: (id) => ['nonprofits', 'detail', id],
    categories: () => ['nonprofits', 'categories'],
  },

  // ═══════════════════════════════════════════════════════════
  // GRANTS (per-nonprofit)
  // ═══════════════════════════════════════════════════════════
  grants: {
    all: () => ['grants'],
    list: (nonprofitId) => ['grants', 'list', nonprofitId],
    detail: (id) => ['grants', 'detail', id],
    discovery: (nonprofitId) => ['grants', 'discovery', nonprofitId],
    applications: (nonprofitId) => ['grants', 'applications', nonprofitId],
    /** Milestones for one application (v2 workspace Timeline). */
    milestones: (applicationId) => ['grants', 'milestones', applicationId],
    /** All milestones for an org across all applications (Calendar Gantt). */
    allMilestones: (nonprofitId: string) => ['grants', 'all-milestones', nonprofitId],
    /** Extracted requirements for one application (v2 workspace Requirements stage). */
    requirements: (applicationId: string) => ['grants', 'requirements', applicationId],
    /** Eligibility decisions for one application (v2 workspace Eligibility stage). */
    eligibilityDecisions: (applicationId: string) => [
      'grants',
      'eligibility-decisions',
      applicationId,
    ],
    /** Approval events for one application (v2 workspace Review and Approval stage). */
    approvals: (applicationId: string) => ['grants', 'approvals', applicationId],
    /** Append-only audit events for one application (v2 workspace Audit stage). */
    audit: (applicationId: string) => ['grants', 'audit', applicationId],
    /** Org-wide audit feed across every application (Governance Audit Log). */
    orgAudit: (nonprofitId: string) => ['grants', 'org-audit', nonprofitId],
    /** Recorded submissions for one application (v2 workspace Submit and Export stage). */
    submissions: (applicationId: string) => ['grants', 'submissions', applicationId],
    /** Locked package versions for one application (v2 workspace Review and Approval stage). */
    packageVersions: (applicationId: string) => ['grants', 'package-versions', applicationId],
    /** Active platform grant-drafting playbooks (Library -> Playbooks viewer). */
    playbooks: (nonprofitId?: string) => ['grants', 'playbooks', nonprofitId ?? null],
  },

  // ═══════════════════════════════════════════════════════════
  // CAMPAIGNS (per-nonprofit)
  // ═══════════════════════════════════════════════════════════
  campaigns: {
    all: () => ['campaigns'],
    list: (nonprofitId) => ['campaigns', 'list', nonprofitId],
    detail: (id) => ['campaigns', 'detail', id],
    /** Typed edges: program, event, grant, custom (see `campaign_entities`). */
    entities: (campaignId: string) => ['campaigns', 'entities', campaignId],
  },

  // ═══════════════════════════════════════════════════════════
  // FINANCIALS (per-nonprofit)
  // ═══════════════════════════════════════════════════════════
  financials: {
    all: () => ['financials'],
    transactions: (nonprofitId) => ['financials', 'transactions', nonprofitId],
    budgets: (nonprofitId) => ['financials', 'budgets', nonprofitId],
    /** Manual cash/bank accounts (`financial_accounts`), D1.8e. */
    accounts: (nonprofitId: string | null | undefined) => ['financials', 'accounts', nonprofitId],
    /** Plaid connections and accounts, read together as one unit (D1.8d, D1.8e). */
    plaid: (nonprofitId: string | null | undefined) => ['financials', 'plaid', nonprofitId],
  },

  // ═══════════════════════════════════════════════════════════
  // INTEGRATIONS (per-nonprofit connector rows)
  // ═══════════════════════════════════════════════════════════
  integrations: {
    all: () => ['integrations'],
    /** `integration_connectors` rows: provider + status truth for a workspace (D1.8e). */
    connectors: (nonprofitId: string | null | undefined) => [
      'integrations',
      'connectors',
      nonprofitId,
    ],
  },

  // ═══════════════════════════════════════════════════════════
  // DONATIONS (per-nonprofit, SINGLE SOURCE OF TRUTH)
  // Used by: useDonations, useCampaigns, useDashboard,
  //          useFinancialData, useImpactPortfolio
  // ═══════════════════════════════════════════════════════════
  donations: {
    all: () => ['donations'],
    list: (nonprofitId) => ['donations', 'list', nonprofitId],
    donor: (profileId) => ['donations', 'donor', profileId],
  },

  // ═══════════════════════════════════════════════════════════
  // FUNDS (per-nonprofit)
  // ═══════════════════════════════════════════════════════════
  funds: {
    all: () => ['funds'],
    list: (nonprofitId) => ['funds', 'list', nonprofitId],
  },

  // ═══════════════════════════════════════════════════════════
  // GOALS (per-nonprofit)
  // ═══════════════════════════════════════════════════════════
  goals: {
    all: () => ['goals'],
    list: (nonprofitId) => ['goals', 'list', nonprofitId],
  },

  // ═══════════════════════════════════════════════════════════
  // PROGRAMS (per-nonprofit)
  // ═══════════════════════════════════════════════════════════
  programs: {
    all: () => ['programs'],
    list: (nonprofitId) => ['programs', 'list', nonprofitId],
    detail: (id) => ['programs', 'detail', id],
  },

  // ═══════════════════════════════════════════════════════════
  // EVENTS
  // ═══════════════════════════════════════════════════════════
  events: {
    all: () => ['events'],
    list: (nonprofitId) => ['events', 'list', nonprofitId],
    global: () => ['events', 'global'],
    detail: (id) => ['events', 'detail', id],
  },

  // ═══════════════════════════════════════════════════════════
  // DASHBOARD AGGREGATE DATA
  // ═══════════════════════════════════════════════════════════
  dashboard: {
    all: (nonprofitId) => ['dashboard', nonprofitId],
    overview: (nonprofitId) => ['dashboard', nonprofitId, 'overview'],
    donations: (nonprofitId) => ['dashboard', nonprofitId, 'donations'],
    grantCount: (nonprofitId) => ['dashboard', nonprofitId, 'grantCount'],
    eventCount: (nonprofitId) => ['dashboard', nonprofitId, 'eventCount'],
    campaigns: (nonprofitId) => ['dashboard', nonprofitId, 'campaigns'],
  },

  // ═══════════════════════════════════════════════════════════
  // TEAM & INVITATIONS
  // ═══════════════════════════════════════════════════════════
  team: {
    all: () => ['team'],
    list: (nonprofitId) => ['team', 'list', nonprofitId],
    invitations: (nonprofitId) => ['team', 'invitations', nonprofitId],
  },

  // ═══════════════════════════════════════════════════════════
  // TEAM ASSIGNMENTS (cross-entity: who's assigned to what)
  // ═══════════════════════════════════════════════════════════
  teamAssignments: {
    all: () => ['teamAssignments'],
    list: (nonprofitId) => ['teamAssignments', 'list', nonprofitId],
    byEntity: (entityType, entityId) => ['teamAssignments', entityType, entityId],
    byMember: (profileId) => ['teamAssignments', 'member', profileId],
  },

  // ═══════════════════════════════════════════════════════════
  // NONPROFIT SNAPSHOT (for Phil AI context)
  // ═══════════════════════════════════════════════════════════
  snapshot: {
    org: (nonprofitId) => ['snapshot', 'org', nonprofitId],
  },

  // ═══════════════════════════════════════════════════════════
  // USER PROFILES
  // ═══════════════════════════════════════════════════════════
  profile: {
    all: () => ['profile'],
    detail: (userId) => ['profile', 'detail', userId],
  },

  // ═══════════════════════════════════════════════════════════
  // TOOLKIT (generic tables)
  // ═══════════════════════════════════════════════════════════
  toolkit: {
    all: () => ['toolkit'],
    table: (table, nonprofitId) => ['toolkit', table, nonprofitId],
  },
};
