/**
 * Single export surface for Phil capabilities (pack defaults, nav modes, job list).
 * Policy registries remain canonical in philPolicyEngine; this module adds derived maps only.
 */
import {
  getPhilJobDefinition,
  PHIL_JOB_REGISTRY,
  type PhilDisplayPack,
  type PhilJobId,
  type PhilPack,
} from './philPolicyEngine.ts';
import { CONNECTOR_WRITE_CAPABILITY_NAMES } from './world-model/registry/connectorWriteCapabilities.ts';
import { derivedGateWrites } from './lam/tools/derived/lists.ts';

/** Bump when job definitions or default capabilities change (analytics / generator). */
export const PHIL_MANIFEST_VERSION = '2026.04.19';

/** Fallback capability when a named job does not match (per pack). */
export const PHIL_PACK_DEFAULT_CAPABILITY: Record<PhilPack, string> = {
  general: 'org.strategy',
  team: 'team.members.manage',
  financials: 'finance.reporting',
  donors: 'donors.outreach',
  campaigns: 'campaigns.publish',
  grants: 'grants.submission',
  events: 'events.execution',
  programs: 'programs.delivery',
};

/**
 * Dashboard / shell `modeKey` → default `capabilityKey` for Phil sends.
 * Includes workspace + featured nav ids so every shell tab resolves cleanly.
 */
export const PHIL_CAPABILITY_BY_MODE_KEY: Record<string, string> = {
  phil: PHIL_PACK_DEFAULT_CAPABILITY.general,
  team: PHIL_PACK_DEFAULT_CAPABILITY.team,
  volunteers: PHIL_PACK_DEFAULT_CAPABILITY.team,
  financials: PHIL_PACK_DEFAULT_CAPABILITY.financials,
  donors: PHIL_PACK_DEFAULT_CAPABILITY.donors,
  campaigns: PHIL_PACK_DEFAULT_CAPABILITY.campaigns,
  grants: PHIL_PACK_DEFAULT_CAPABILITY.grants,
  events: PHIL_PACK_DEFAULT_CAPABILITY.events,
  programs: PHIL_PACK_DEFAULT_CAPABILITY.programs,
  marketing: PHIL_PACK_DEFAULT_CAPABILITY.campaigns,
  'client-portal': PHIL_PACK_DEFAULT_CAPABILITY.general,
  impact: PHIL_PACK_DEFAULT_CAPABILITY.programs,
  settings: PHIL_PACK_DEFAULT_CAPABILITY.general,
  about: PHIL_PACK_DEFAULT_CAPABILITY.general,
  'platform-admin': PHIL_PACK_DEFAULT_CAPABILITY.general,
  'discovery-map': PHIL_PACK_DEFAULT_CAPABILITY.general,
  trail: PHIL_PACK_DEFAULT_CAPABILITY.general,
  // Verification surface nav id (workspace trust page, added 2026-06-11).
  verification: PHIL_PACK_DEFAULT_CAPABILITY.general,
  // Converged Home landing (overview + trail merged, 2026-06-11).
  home: PHIL_PACK_DEFAULT_CAPABILITY.general,
};

export type PhilJobManifestEntry = {
  id: PhilJobId;
  label: string;
  pack: PhilPack;
  defaultCapabilityKey: string;
  goal: string;
};

export const listPhilJobs = (): PhilJobManifestEntry[] =>
  (Object.keys(PHIL_JOB_REGISTRY) as PhilJobId[]).map((id) => {
    const job = PHIL_JOB_REGISTRY[id];
    return {
      id,
      label: job.label,
      pack: job.pack,
      defaultCapabilityKey: job.defaultCapabilityKey,
      goal: job.goal,
    };
  });

export const getPhilJobMeta = (jobId: string | null | undefined): PhilJobManifestEntry | null => {
  const def = getPhilJobDefinition(jobId);
  if (!def) return null;
  return {
    id: def.id,
    label: def.label,
    pack: def.pack,
    defaultCapabilityKey: def.defaultCapabilityKey,
    goal: def.goal,
  };
};

/**
 * Client starter-palette entry, projected from the job registry. A job appears
 * only when it declares the starter surface (starterDescription + starterPrompt
 * + displayPack). This is the single source for the generated PHIL_JOB_STARTERS;
 * the client no longer hand-maintains a parallel copy.
 */
export type PhilJobStarterEntry = {
  id: PhilJobId;
  label: string;
  pack: PhilDisplayPack;
  description: string;
  prompt: string;
  sourceContext?: Record<string, unknown>;
};

/** Project starter chips from the registry, in registry order. */
export const listPhilJobStarters = (): PhilJobStarterEntry[] =>
  (Object.keys(PHIL_JOB_REGISTRY) as PhilJobId[]).flatMap((id) => {
    const job = PHIL_JOB_REGISTRY[id];
    if (!job.starterDescription || !job.starterPrompt || !job.displayPack) return [];
    const entry: PhilJobStarterEntry = {
      id,
      label: job.label,
      pack: job.displayPack,
      description: job.starterDescription,
      prompt: job.starterPrompt,
    };
    if (job.starterSourceContext) entry.sourceContext = job.starterSourceContext;
    return [entry];
  });

// ── Phil feature access matrix (read / write / governance per workspace feature) ──
//
// The declarative contract for what Phil may read and write per workspace tab and
// at what governance level. Consumed UI-side via getPhilAccess (the generated
// client mirror) to render affordances, and edge-side to enforce the level before
// a work item executes. Distinct from userCanAccessNonprofit in ./philAccess.ts,
// which checks membership; this checks the capability-level grant.
//
// Levels:
//   'auto'    model may commit in-turn, bounded and evidence-gated and audited
//   'approve' model proposes a phil_work_items row, a human clicks Approve and Run
//   'confirm' model stages, a human explicitly confirms a high-stakes action
//   'none'    no write path
//
// Write actions key on the REAL action identifier the execute path sees
// (assistantActions names in WRITE_ACTIONS, or v3 edge action names).
//
// Invariant (enforced by philFeatureAccess.test.ts): no entry lists a score,
// rank, or money-movement action as writable. Phil never writes the Verification
// Score and never moves money, by design.

export type PhilWriteLevel = 'auto' | 'approve' | 'confirm' | 'none';

export type PhilFeatureWrite = {
  /** Real action id the execute path sees (assistantActions or v3 edge action). */
  action: string;
  level: PhilWriteLevel;
};

export type PhilFeatureAccess = {
  capabilityKey: string;
  read: 'full' | 'scoped';
  writes: PhilFeatureWrite[];
};

// The literal entries are the pre-F3 grants. A tool declared after cell F3
// adds its own through `gate: { feature, level }` on its declaration; with no
// `gate` it stays absent here and `actionWriteLevel` denies it (fail closed).
const PRE_F3_FEATURE_ACCESS: Record<string, PhilFeatureAccess> = {
  grants: {
    capabilityKey: PHIL_PACK_DEFAULT_CAPABILITY.grants,
    read: 'full',
    writes: [
      { action: 'grant_draft', level: 'confirm' },
      { action: 'grant-create', level: 'confirm' },
      { action: 'grant-save-to-workspace', level: 'approve' },
      { action: 'grant_submit', level: 'confirm' },
      { action: 'grant_outcome', level: 'confirm' },
      // The two human sign-off surfaces. Both stamp WHO decided (`grant_approve`
      // writes approved_by_user; `grant_approval` appends one immutable
      // reviewer-role row to the four-role chain), so both are `confirm`: a
      // person confirms them, and no autonomy level may delegate that.
      { action: 'grant_approve', level: 'confirm' },
      { action: 'grant_approval', level: 'confirm' },
      // The funding-to-work arrow, added 2026-09-04. Both `confirm`, and
      // neither may ever be delegated to an autonomy level: `record_awarded_grant`
      // asserts that a grant was WON, and `propose_grant_allocation` says which
      // program a funder's money pays for. Those are statements about restricted
      // funds, so a person confirms them.
      { action: 'record_awarded_grant', level: 'confirm' },
      { action: 'propose_grant_allocation', level: 'confirm' },
    ],
  },
  programs: {
    capabilityKey: PHIL_PACK_DEFAULT_CAPABILITY.programs,
    read: 'full',
    writes: [
      { action: 'program-create', level: 'approve' },
      { action: 'program-artifact-approve', level: 'confirm' },
      { action: 'program-artifact-publish', level: 'confirm' },
    ],
  },
  financials: {
    capabilityKey: PHIL_PACK_DEFAULT_CAPABILITY.financials,
    read: 'full',
    writes: [
      { action: 'sid-expense-intake', level: 'confirm' },
      { action: 'sid-vendor-add', level: 'confirm' },
      { action: 'sid-overhead-setup', level: 'confirm' },
      { action: 'donor-add', level: 'confirm' },
      // Assigns an existing transaction to a category. Reclassifies a recorded
      // figure rather than moving any money, so `approve` rather than `confirm`.
      { action: 'expense_categorize', level: 'confirm' },
      // Wave H: stage Inbox match (Wave B columns) and payroll allocation rows.
      // Approve only; Phil never moves cash or cuts paychecks.
      { action: 'transaction_match', level: 'confirm' },
      { action: 'payroll_allocate', level: 'confirm' },
      // Connector writes (2026-09-23, T451): a record pushed OUT to the org's own
      // CRM or books. Generated from the connector registry, always `confirm`, so
      // no autonomy level may delegate one. The donor-shaped ones sit here beside
      // donor-add, which is where donor record writes already live in this gate.
      ...CONNECTOR_WRITE_CAPABILITY_NAMES.map((action) => ({ action, level: 'confirm' as const })),
    ],
  },
  // The Mission Ledger: the org's own account of who it is (mission, pillars,
  // aspirations, voice). Not a dashboard window of its own, so this entry keys
  // the edge actions rather than a nav tab. Identity edits are reversible and
  // revision-tracked but they reshape every downstream draft, so `approve`.
  mission: {
    capabilityKey: PHIL_PACK_DEFAULT_CAPABILITY.general,
    read: 'full',
    writes: [
      { action: 'mission_seed', level: 'confirm' },
      { action: 'mission_edit', level: 'confirm' },
    ],
  },
  // Phil's own workspace. `skill_builder` writes a saved org skill recipe, which
  // shapes future turns for everyone in the workspace, so it is not `auto`.
  phil: {
    capabilityKey: PHIL_CAPABILITY_BY_MODE_KEY.phil,
    read: 'full',
    writes: [
      { action: 'skill_builder', level: 'confirm' },
      { action: 'stage_monitor_commit', level: 'confirm' },
      { action: 'retire_monitor_commit', level: 'confirm' },
      // Installs an approved widget card (runs only where `phil.widget_create` is on).
      { action: 'stage_widget_create', level: 'confirm' },
    ],
  },
  events: {
    capabilityKey: PHIL_PACK_DEFAULT_CAPABILITY.events,
    read: 'full',
    writes: [{ action: 'event-create', level: 'approve' }],
  },
  // Campaign drafts. Flipped from an implicit `none` (no entry) when the
  // client-bridge write capabilities were offered to the aware loop: the
  // ACTION_HANDLERS path already existed, so denying it here would make the
  // offered tool theater.
  campaigns: {
    capabilityKey: PHIL_PACK_DEFAULT_CAPABILITY.campaigns,
    read: 'full',
    writes: [{ action: 'campaign-create', level: 'approve' }],
  },
  team: {
    capabilityKey: PHIL_PACK_DEFAULT_CAPABILITY.team,
    read: 'full',
    writes: [
      { action: 'team-invite', level: 'approve' },
      { action: 'member-task-assign', level: 'approve' },
      // The coordination loop (2026-09-15): a drafted volunteer confirmation
      // that a named approver sends through the doors. Phil never sends.
      { action: 'draft_volunteer_confirmation', level: 'confirm' },
    ],
  },
  // Group C (2026-08-24): the client already auto-ran this at `safe`; the
  // server had no entry, so `actionWriteLevel` was `none`. Founder call: add
  // it as `approve`, same as the other three workspace-content writes. The
  // capability key matches ACTION_CAPABILITY_KEYS on the client.
  volunteers: {
    capabilityKey: 'volunteers.intake',
    read: 'full',
    writes: [{ action: 'volunteer-opportunity-create', level: 'approve' }],
  },
  // The Giving Map (route id `discovery-map`): the organization's presence on
  // the public map. FOUNDER DECISION 2026-07-28: this IS a write surface.
  //
  // This entry was `writes: []` while three real write capabilities with
  // working handlers existed in world-model/registry/writeCapabilities.ts.
  // The effect of the empty list was that the aware loop's offered Discovery
  // writes resolved to `none` here and the write gate denied them even with
  // PHIL_V3_ACTION_TOOLS_ENABLED on. Listing them resolves the contradiction
  // in favour of the capabilities. (PHIL_ACTION_CAPABILITY_NAMES later grew
  // the client-bridge four; those live under events / team / campaigns.)
  //
  // `approve` rather than `auto`: each one changes what the public sees, and an
  // outward-facing change gets a human click even though it is reversible.
  'discovery-map': {
    capabilityKey: PHIL_CAPABILITY_BY_MODE_KEY['discovery-map'],
    read: 'full',
    writes: [
      { action: 'set_public_context_enabled', level: 'confirm' },
      { action: 'set_program_public_visibility', level: 'confirm' },
      { action: 'set_campaign_map_visibility', level: 'confirm' },
    ],
  },
  verification: {
    capabilityKey: PHIL_CAPABILITY_BY_MODE_KEY.verification,
    read: 'full',
    writes: [],
  },
  home: {
    capabilityKey: PHIL_CAPABILITY_BY_MODE_KEY.home,
    read: 'full',
    writes: [],
  },
};

/** Resolve the access entry for a feature id; null when unknown. */
export const PHIL_FEATURE_ACCESS: Record<string, PhilFeatureAccess> = Object.fromEntries(
  Object.entries(PRE_F3_FEATURE_ACCESS).map(([feature, entry]) => {
    const added = derivedGateWrites(feature).filter(
      (write) => !entry.writes.some((existing) => existing.action === write.action),
    );
    return [feature, added.length > 0 ? { ...entry, writes: [...entry.writes, ...added] } : entry];
  }),
);

export function getFeatureAccess(featureId: string): PhilFeatureAccess | null {
  return PHIL_FEATURE_ACCESS[featureId] ?? null;
}

/**
 * Flat lookup of the granted write level for an action across all features.
 * Fails closed: returns 'none' when no feature grants the action. The edge
 * execute path calls this to enforce the level before a work item runs.
 */
export function actionWriteLevel(action: string): PhilWriteLevel {
  for (const entry of Object.values(PHIL_FEATURE_ACCESS)) {
    const write = entry.writes.find((candidate) => candidate.action === action);
    if (write) return write.level;
  }
  return 'none';
}
