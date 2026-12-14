/**
 * Stage 1 Constrained Pillar + Intent Router (`phil-31b-router` / deterministic hybrid).
 *
 * Classifies an incoming workspace turn onto 11 nonprofit pillars and 5 intents,
 * resolves `settings:<subTab>` navigation targets, preserves `search_org_knowledge`
 * and `open_passage` across workspace pillars, and offers a cross-pillar staging
 * pack on document-intake turns.
 *
 * Pure + optional `Provider` seam for guided JSON classification. No `any`, no em dashes.
 */

import { isValidNavigateTarget } from '../../lam/navigateModeKeys.ts';
import { type EnvGetter, modelForTier } from '../providers/routing.ts';
import type { Provider } from '../providers/types.ts';
import { attachGroundingReadPool } from './grounding.ts';
import { declaredPillarWrites } from '../../lam/tools/mod.ts';
// prettier-ignore
import { detectDocumentIntakeTurn, isDocumentIntakeReadTool, isDocumentIntakeWriteTool, selectDocumentIntakePack, selectStandardPillarPack } from './pillarWriteRank.ts';
import type { AgentActionTool, AgentReadTool } from './types.ts';

export { detectDocumentIntakeTurn, isDocumentIntakeReadTool, isDocumentIntakeWriteTool };

// prettier-ignore
export const PILLAR_IDS = [
  'grants', 'finance', 'donors', 'programs', 'campaigns', 'events',
  'team', 'settings', 'compliance', 'connectors', 'workspace',
] as const;
export type PillarId = (typeof PILLAR_IDS)[number];

export const PILLAR_INTENTS = ['answer', 'stage_action', 'draft', 'navigate', 'clarify'] as const;
export type PillarIntent = (typeof PILLAR_INTENTS)[number];

// prettier-ignore
export const SETTINGS_SEMANTIC_TARGETS = [
  'settings:organization', 'settings:giving', 'settings:integrations', 'settings:team',
  'settings:billing', 'settings:notifications', 'settings:security', 'settings:public-profile',
  'settings:skills', 'settings:export-reports', 'settings:phil-ai', 'settings:delete-account',
] as const;
export type SettingsSemanticTarget = (typeof SETTINGS_SEMANTIC_TARGETS)[number];

export const DEPRECATED_MODEL_TRAP_TOOLS: ReadonlySet<string> = new Set(['list_open_grants']);
export const isDeprecatedModelTrapTool = (name: string): boolean =>
  DEPRECATED_MODEL_TRAP_TOOLS.has(name.trim());

// prettier-ignore
export const PILLAR_ROUTE_JSON_SCHEMA: Readonly<Record<string, unknown>> = {
  type: 'object',
  additionalProperties: false,
  properties: {
    primaryPillar: { type: 'string', enum: [...PILLAR_IDS] },
    secondaryPillars: { type: 'array', items: { type: 'string', enum: [...PILLAR_IDS] } },
    intent: { type: 'string', enum: [...PILLAR_INTENTS] },
    settingsTarget: { anyOf: [{ type: 'string', enum: [...SETTINGS_SEMANTIC_TARGETS] }, { type: 'null' }] },
  },
  required: ['primaryPillar', 'secondaryPillars', 'intent', 'settingsTarget'],
};

// prettier-ignore
const SETTINGS_TO_NAVIGABLE_SURFACE: Readonly<Record<string, string>> = {
  'settings:organization': 'settings:org-profile', 'settings:org-profile': 'settings:org-profile',
  'settings:giving': 'settings:giving', 'settings:integrations': 'settings:integrations',
  'settings:team': 'settings:team-permissions', 'settings:team-permissions': 'settings:team-permissions',
  'settings:billing': 'settings:billing', 'settings:notifications': 'settings:phil-ai',
  'settings:security': 'settings:security', 'settings:public-profile': 'settings:public-profile',
  'settings:skills': 'settings:skills', 'settings:export-reports': 'settings:export-reports',
  'settings:phil-ai': 'settings:phil-ai', 'settings:delete-account': 'settings:delete-account',
  'settings:verification': 'verification',
};

export function resolveNavigableSettingsSurface(rawTarget: string): string {
  const key = rawTarget.trim().toLowerCase();
  const mapped = SETTINGS_TO_NAVIGABLE_SURFACE[key] ?? key;
  return isValidNavigateTarget(mapped) ? mapped : 'settings';
}

export interface PillarCanonicalToolSpec {
  readonly reads: readonly string[];
  readonly writes: readonly string[];
}

// prettier-ignore
const ROUTER_WRITES: Readonly<Record<PillarId, readonly string[]>> = {
  grants: [], finance: [], donors: [], programs: ['navigate_user'], campaigns: ['navigate_user'],
  events: ['navigate_user'], team: ['navigate_user'], settings: ['navigate_user'],
  compliance: ['navigate_user', 'open_record'], connectors: ['navigate_user'],
  workspace: ['navigate_user', 'open_record'],
};

const DOC_KNOWLEDGE_READS = ['search_org_knowledge', 'open_passage'] as const;

// prettier-ignore
const PILLAR_READS: Readonly<Record<PillarId, readonly string[]>> = {
  grants: ['list_grant_applications', 'list_awarded_grants', 'list_grant_allocations', 'search_tracked_opportunities', 'find_grants_live', 'delegate_to_grants', ...DOC_KNOWLEDGE_READS],
  finance: ['list_recent_transactions', 'get_burn_summary', 'list_funds', 'list_budgets', 'get_program_cost_snapshot', 'delegate_to_auditor', 'delegate_to_disbursements', 'delegate_to_board', 'who_can_do', ...DOC_KNOWLEDGE_READS],
  donors: ['get_giving_summary', 'list_recent_donations', 'list_top_donors', 'list_lapsed_donors', 'list_unthanked_gifts', 'delegate_to_development', 'who_can_do', ...DOC_KNOWLEDGE_READS],
  programs: ['list_active_programs', 'get_program_detail', 'get_program_cost_snapshot', 'list_volunteers', 'list_coordination_loops', 'delegate_to_programs', 'delegate_to_cases', 'delegate_to_verification', ...DOC_KNOWLEDGE_READS],
  campaigns: ['list_active_campaigns', 'list_program_campaigns', 'get_giving_summary', 'delegate_to_development'],
  events: ['list_recent_events', 'check_org_calendar', 'list_volunteers', 'list_coordination_loops'],
  team: ['list_team_members', 'get_teammate_activity', 'list_open_work_items', 'list_volunteers', 'delegate_to_cases', 'delegate_to_board'],
  settings: ['get_integration_status', 'get_verification_status', 'list_team_members', ...DOC_KNOWLEDGE_READS],
  compliance: ['get_compliance_posture', 'get_verification_status', 'list_verification_attestations', 'get_reporting_readiness', 'delegate_to_compliance', 'delegate_to_verification', 'delegate_to_board', ...DOC_KNOWLEDGE_READS],
  connectors: ['get_integration_status', 'connect_integration', ...DOC_KNOWLEDGE_READS],
  workspace: ['list_active_programs', 'list_grant_applications', 'get_giving_summary', 'get_burn_summary', 'list_open_work_items', 'get_activity_digest', 'list_team_members', 'get_teammate_activity', 'delegate_to_auditor', 'delegate_to_grants', 'delegate_to_programs', 'delegate_to_development', ...DOC_KNOWLEDGE_READS],
};

function canonicalTools(pillar: PillarId): PillarCanonicalToolSpec {
  const writes = [...new Set([...declaredPillarWrites(pillar), ...ROUTER_WRITES[pillar]])];
  return { reads: PILLAR_READS[pillar], writes };
}

// prettier-ignore
export const PILLAR_CANONICAL_TOOLS: Readonly<Record<PillarId, PillarCanonicalToolSpec>> = {
  grants: canonicalTools('grants'), finance: canonicalTools('finance'), donors: canonicalTools('donors'),
  programs: canonicalTools('programs'), campaigns: canonicalTools('campaigns'), events: canonicalTools('events'),
  team: canonicalTools('team'), settings: canonicalTools('settings'), compliance: canonicalTools('compliance'),
  connectors: canonicalTools('connectors'), workspace: canonicalTools('workspace'),
};

export interface PillarRouteInput {
  readonly question: string;
  readonly pageContext?: string | null;
}

export interface PillarRouteDecision {
  readonly primaryPillar: PillarId;
  readonly secondaryPillars: readonly PillarId[];
  readonly intent: PillarIntent;
  readonly settingsTarget: SettingsSemanticTarget | null;
  readonly navigateTarget: string | null;
  readonly source: 'deterministic' | 'model' | 'fallback';
  readonly requestText?: string;
  readonly isDocumentIntake?: boolean;
}

// prettier-ignore
const PILLAR_PATTERNS: ReadonlyArray<{ pillar: Exclude<PillarId, 'workspace'>; re: RegExp }> = [
  { pillar: 'campaigns', re: /\b(campaigns?|fundraiser\s+campaign|giving\s+tuesday|peer[-\s]to[-\s]peer|annual\s+fund\s+campaign)\b/i },
  { pillar: 'events', re: /\b(events?|gala|rsvps?|auctions?|benefit\s+dinner|ticketed|workshop\s+event|community\s+day)\b/i },
  { pillar: 'team', re: /\b(teammates?|team\s+members?|staff\s+roster|invite\s+(?:[a-z]+\s+){1,3}to\s+(?:our\s+|the\s+)?team|invite\s+(?:a\s+)?(?:member|colleague|teammate|staff)|assign\s+(?:a\s+)?task|who\s+is\s+on\s+our\s+team|board\s+members?)\b/i },
  { pillar: 'connectors', re: /\b(quickbooks|plaid|salesforce|bloomerang|little\s+green\s+light|donorperfect|neon\s+crm|kindful|blackbaud|hubspot|givebutter|mailchimp|sync\s+status|connect\s+(?:our\s+)?(?:crm|accounting|bank))\b/i },
  { pillar: 'settings', re: /\b(settings?|payout\s+account|two[-\s]factor|2fa|billing\s+plan|subscription|upgrade\s+plan|payment\s+method|delete\s+account|notification\s+preferences?|role\s+permissions?|autonomy\s+mode|public\s+profile\s+setting|change\s+our\s+(?:org|organization)\s+(?:profile|name|address|logo))\b/i },
  { pillar: 'compliance', re: /\b(compliance|ab\s*488|rrf[-\s]?1|form\s+990\s+filing|attorney\s+general|charitable\s+trusts?|good\s+standing|verification\s+score|attestations?)\b/i },
  { pillar: 'grants', re: /\b(grants?|nofo|rfp|funder|foundations?|loi|letter\s+of\s+inquiry|award(?:ed)?\s+grant|grant\s+allocations?|grant\s+applications?|subaward)\b/i },
  { pillar: 'donors', re: /\b(donors?|donations?|gifts?|pledges?|lapsed\s+donors?|unthanked|stewardship|thank[-\s]you\s+letter|giving\s+link|major\s+gifts?|daf|every\.org|appeal\s+letter)\b/i },
  { pillar: 'finance', re: /\b(finances?|financials?|burn(?:\s+rate)?|monthly\s+burn|transactions?|expenses?|budgets?|operating\s+budgets?|fund\s+balances?|unrestricted|restricted\s+(?:vs\.?|versus|and|or|funds?|balances?|cash|net\s+assets?)|net\s+assets?|cash\s+on\s+hand|program\s+costs?|payroll|vendors?|invoices?|bookkeeping|cash\s+flow|overhead|uncoded)\b/i },
  { pillar: 'programs', re: /\b(programs?|beneficiaries|enrollments?|case\s+intake|cohorts?|curricul(?:um|a)|tutoring|shelter|clinic|services\s+we\s+run|volunteers?)\b/i },
];

// prettier-ignore
const SETTINGS_RULES: ReadonlyArray<{ target: SettingsSemanticTarget; re: RegExp }> = [
  { target: 'settings:giving', re: /\b(payout|stripe\s+payout|bank\s+payout|giving\s+settings?|donation\s+payout)\b/i },
  { target: 'settings:integrations', re: /\b(integrations?|connectors?|quickbooks|plaid|salesforce|bloomerang|connect\s+(?:our|a)\s+(?:crm|bank|books|system))\b/i },
  { target: 'settings:team', re: /\b(permissions?|roles?|seat|autonomy|who\s+can\s+approve|team\s+settings?)\b/i },
  { target: 'settings:billing', re: /\b(billing|invoices?|subscription|plan|upgrade|payment\s+method|credit\s+card)\b/i },
  { target: 'settings:notifications', re: /\b(notifications?|alerts?|email\s+digest|reminders?|phil\s+tone|phil\s+ai)\b/i },
  { target: 'settings:security', re: /\b(two[-\s]factor|2fa|password|security)\b/i },
  { target: 'settings:public-profile', re: /\b(public\s+profile|visibility\s+setting)\b/i },
  { target: 'settings:delete-account', re: /\b(delete\s+(?:my\s+|our\s+)?account|erase\s+account)\b/i },
  { target: 'settings:organization', re: /\b(org(?:anization)?\s+(?:profile|name|ein|fiscal\s+year|logo|details)|my\s+profile|account\s+profile|settings?)\b/i },
];

// prettier-ignore
function detectIntent(q: string, primary: PillarId, hasSettingsTarget: boolean, isDocIntake: boolean): PillarIntent {
  if (/\b(go\s+to|take\s+me\s+to|open\s+(?:the\s+)?|navigate\s+to|where\s+(?:do\s+i|can\s+i|is))\b/i.test(q)) return 'navigate';
  if (isDocIntake) return 'stage_action';
  if (primary === 'settings' && hasSettingsTarget) return 'navigate';
  if (/\b(draft|write\s+(?:a|an|our|the)\s+(?:loi|letter|appeal|thank[-\s]you|grant|narrative|proposal|confirmation))\b/i.test(q)) return 'draft';
  if (/\b(create|add|log|record|invite|assign|allocate|categorize|match|connect|set\s+up|launch|start\s+a\s+new|register|publish|hide|show\s+on\s+map)\b/i.test(q)) return 'stage_action';
  return 'answer';
}

// prettier-ignore
const PAGE_TO_PILLAR: Readonly<Record<string, PillarId>> = {
  grants: 'grants', financials: 'finance', finance: 'finance', donors: 'donors',
  programs: 'programs', events: 'events', team: 'team', settings: 'settings',
  verification: 'compliance', compliance: 'compliance', org: 'workspace', home: 'workspace',
  overview: 'workspace', workspace: 'workspace',
};

// prettier-ignore
const PILLAR_DEFAULT_SURFACE: Readonly<Record<PillarId, string | null>> = {
  grants: 'grants', finance: 'financials', donors: 'donors', programs: 'programs',
  campaigns: 'programs', events: 'events', team: 'team', settings: 'settings',
  compliance: 'verification', connectors: 'settings:integrations', workspace: null,
};

// prettier-ignore
const DOC_INTAKE_SECONDARY: readonly PillarId[] = ['finance', 'programs', 'grants', 'donors', 'compliance'];

export function routeTurnToPillar(input: PillarRouteInput): PillarRouteDecision {
  const q = (input.question ?? '').trim();
  const isDocIntake = detectDocumentIntakeTurn(q);
  const matched: PillarId[] = PILLAR_PATTERNS.filter(({ re }) => re.test(q)).map(
    ({ pillar }) => pillar,
  );
  const settingsCandidate = isDocIntake
    ? null
    : (SETTINGS_RULES.find((r) => r.re.test(q))?.target ?? null);
  if (
    settingsCandidate &&
    /\b(settings?|payout\s+account|two[-\s]factor|2fa|role\s+permissions?|notification\s+preferences?)\b/i.test(
      q,
    )
  ) {
    const idx = matched.indexOf('settings');
    if (idx > 0) matched.splice(idx, 1);
    if (idx !== 0) matched.unshift('settings');
  } else if (
    settingsCandidate &&
    !matched.includes('settings') &&
    /\b(change|update|configure|turn\s+on|enable|disable|where|how\s+do\s+i|manage)\b/i.test(q)
  ) {
    matched.unshift('settings');
  }

  const pageRoot = (input.pageContext ?? '').trim().toLowerCase().split(':')[0] ?? '';
  const primaryPillar: PillarId = matched[0] ?? PAGE_TO_PILLAR[pageRoot] ?? 'workspace';
  const secondaryPillars = isDocIntake
    ? [...new Set([...matched, ...DOC_INTAKE_SECONDARY])]
        .filter((p) => p !== primaryPillar)
        .slice(0, 4)
    : matched.filter((p) => p !== primaryPillar).slice(0, 2);
  const settingsTarget = isDocIntake
    ? null
    : primaryPillar === 'settings' || secondaryPillars.includes('settings')
      ? (settingsCandidate ?? 'settings:organization')
      : primaryPillar === 'connectors'
        ? 'settings:integrations'
        : null;

  const intent = detectIntent(q, primaryPillar, settingsTarget !== null, isDocIntake);
  const navigateTarget = settingsTarget
    ? resolveNavigableSettingsSurface(settingsTarget)
    : intent === 'navigate'
      ? PILLAR_DEFAULT_SURFACE[primaryPillar]
      : null;

  return {
    primaryPillar,
    secondaryPillars,
    intent,
    settingsTarget,
    navigateTarget,
    source:
      isDocIntake || matched.length > 0 || settingsTarget !== null ? 'deterministic' : 'fallback',
    requestText: q,
    ...(isDocIntake ? { isDocumentIntake: true } : {}),
  };
}

const isPillarId = (v: unknown): v is PillarId =>
  typeof v === 'string' && (PILLAR_IDS as readonly string[]).includes(v);
const isPillarIntent = (v: unknown): v is PillarIntent =>
  typeof v === 'string' && (PILLAR_INTENTS as readonly string[]).includes(v);
const isSettingsTarget = (v: unknown): v is SettingsSemanticTarget =>
  typeof v === 'string' && (SETTINGS_SEMANTIC_TARGETS as readonly string[]).includes(v);

export async function routeTurnToPillarWithModel(
  input: PillarRouteInput,
  provider: Provider,
  env: EnvGetter = Deno.env.get,
): Promise<PillarRouteDecision> {
  const det = routeTurnToPillar(input);
  if (det.source === 'deterministic') return det;
  try {
    const res = await provider.generate({
      model: modelForTier('light', env),
      system:
        'Classify the nonprofit workspace request into primaryPillar, secondaryPillars, intent, and settingsTarget JSON.',
      messages: [{ role: 'user', content: input.question }],
      responseSchema: PILLAR_ROUTE_JSON_SCHEMA,
      maxTokens: 160,
      temperature: 0,
    });
    if (res.errorCode || !res.text) return det;
    const parsed = JSON.parse(res.text) as Record<string, unknown>;
    if (!isPillarId(parsed.primaryPillar) || !isPillarIntent(parsed.intent)) return det;
    const sec = Array.isArray(parsed.secondaryPillars)
      ? parsed.secondaryPillars
          .filter(isPillarId)
          .filter((p) => p !== parsed.primaryPillar)
          .slice(0, 2)
      : [];
    const settingsTarget = isSettingsTarget(parsed.settingsTarget) ? parsed.settingsTarget : null;
    const navigateTarget = settingsTarget
      ? resolveNavigableSettingsSurface(settingsTarget)
      : parsed.intent === 'navigate'
        ? PILLAR_DEFAULT_SURFACE[parsed.primaryPillar]
        : null;
    return {
      primaryPillar: parsed.primaryPillar,
      secondaryPillars: sec,
      intent: parsed.intent,
      settingsTarget,
      navigateTarget,
      source: 'model',
      requestText: input.question,
    };
  } catch {
    return det;
  }
}

export interface ScopeToolsForPillarArgs {
  readonly route: PillarRouteDecision;
  readonly readTools: readonly AgentReadTool[];
  readonly actionTools: readonly AgentActionTool[];
  readonly maxSinglePillarTools?: number;
  readonly maxMultiPillarTools?: number;
  readonly maxDocumentIntakeTools?: number;
  readonly request?: string | null;
}

export interface ScopedPillarTools {
  readonly readTools: AgentReadTool[];
  readonly actionTools: AgentActionTool[];
  readonly totalOffered: number;
}

export function scopeToolsForPillarRoute(args: ScopeToolsForPillarArgs): ScopedPillarTools {
  const requestText = args.request ?? args.route.requestText;
  if (Boolean(args.route.isDocumentIntake) || detectDocumentIntakeTurn(requestText)) {
    const { boundedReads, boundedActions } = selectDocumentIntakePack(
      args.readTools,
      args.actionTools,
      isDeprecatedModelTrapTool,
      requestText,
      args.maxDocumentIntakeTools ?? 32,
    );
    return {
      readTools: attachGroundingReadPool(boundedReads, args.readTools),
      actionTools: boundedActions,
      totalOffered: boundedReads.length + boundedActions.length,
    };
  }

  const pillars: PillarId[] = [args.route.primaryPillar, ...args.route.secondaryPillars];
  const totalCap =
    pillars.length > 1 ? (args.maxMultiPillarTools ?? 16) : (args.maxSinglePillarTools ?? 10);
  const { boundedReads, boundedActions } = selectStandardPillarPack({
    readTools: args.readTools,
    actionTools: args.actionTools,
    allowedReads: new Set(pillars.flatMap((p) => PILLAR_CANONICAL_TOOLS[p].reads)),
    allowedWrites: new Set(pillars.flatMap((p) => PILLAR_CANONICAL_TOOLS[p].writes)),
    includeConnectors: pillars.includes('connectors'),
    isTrap: isDeprecatedModelTrapTool,
    totalCap,
    requestText,
  });
  return {
    readTools: attachGroundingReadPool(boundedReads, args.readTools),
    actionTools: boundedActions,
    totalOffered: boundedReads.length + boundedActions.length,
  };
}
