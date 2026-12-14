/**
 * Mind Light Network Wave 1 Phil Tools (Edge / Deno runtime).
 * Pure tool definitions, JSON schemas, and dependency-injected executors for
 * `search_organizations`, `manage_funder_data_room`, and `draft_warm_intro`.
 * Zero `any`, zero direct DB I/O, zero em dashes.
 */
import {
  evaluateDataRoomAccess,
  projectFunderDataRoom,
  type AccessGrantStatus,
  type DataRoomTier,
  type FunderDataRoomConfig,
  type GovernedOrgRecord,
  type VerificationTier,
} from '../network/funderDataRoomProjection.ts';
import {
  runUnifiedOrgSearch,
  type OrgBudgetBand,
  type OrgStakeholderType,
  type UnifiedOrgSearchPorts,
  type UnifiedOrgSearchQuery,
  type UnifiedOrgSearchResult,
} from '../network/unifiedOrgSearch.ts';
import {
  canTransitionWarmIntroStatus,
  generateWarmIntroToken,
  type WarmIntroStatus,
} from '../network/warmIntroToken.ts';
import type { PhilV3Citation } from '../philV3/citation.ts';
import type { ProviderTool } from '../philV3/providers/types.ts';
import type {
  AgentReadTool,
  ReadToolContext,
  ReadToolResult,
  RetrievedSource,
} from '../philV3/agent/types.ts';

export const SEARCH_ORGANIZATIONS_TOOL_NAME = 'search_organizations' as const;
export const MANAGE_FUNDER_DATA_ROOM_TOOL_NAME = 'manage_funder_data_room' as const;
export const DRAFT_WARM_INTRO_TOOL_NAME = 'draft_warm_intro' as const;
export const NETWORK_WAVE1_TOOL_NAMES = [
  SEARCH_ORGANIZATIONS_TOOL_NAME,
  MANAGE_FUNDER_DATA_ROOM_TOOL_NAME,
  DRAFT_WARM_INTRO_TOOL_NAME,
] as const;
export type NetworkWave1ToolName = (typeof NETWORK_WAVE1_TOOL_NAMES)[number];

export interface NetworkWave1DataRoomState {
  config: FunderDataRoomConfig;
  record: GovernedOrgRecord;
}

export interface StagedWarmIntroDraftRecord {
  draftId: string;
  nonprofitId: string;
  targetOrgName: string;
  targetOrgType: OrgStakeholderType;
  targetEin: string | null;
  targetEmail: string | null;
  subject: string;
  messageBody: string;
  status: 'draft';
  tokenHash: string;
  tokenPrefix: string;
  expiresAt: string;
}

export interface NetworkWave1Ports {
  search?: UnifiedOrgSearchPorts;
  loadFunderDataRoom?: (
    id: string,
  ) => Promise<NetworkWave1DataRoomState | null> | NetworkWave1DataRoomState | null;
  stageWarmIntroDraft?: (
    d: Omit<StagedWarmIntroDraftRecord, 'draftId'>,
  ) => Promise<{ draftId: string }> | { draftId: string };
  now?: () => Date;
}

const ORG_TYPES = ['nonprofit', 'foundation', 'corporation'] as const;
const TIERS = ['public_profile', 'standard_room', 'grant_addon'] as const;
const BANDS = 'under_250k,250k_to_1m,1m_to_5m,5m_to_25m,over_25m,unknown'.split(
  ',',
) as OrgBudgetBand[];
const VERIFY_TIERS = 'unverified,email_only,verified_ein_domain'.split(',') as VerificationTier[];
const GRANT_STATUSES = 'none,pending,approved,revoked,denied'.split(',') as AccessGrantStatus[];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const S = { type: 'string' };
const sProps = (keys: string) => Object.fromEntries(keys.split(',').map((k) => [k, S]));
const E = (values: readonly string[]) => ({ type: 'string', enum: [...values] });
const A = (items: Record<string, unknown>) => ({ type: 'array', items });
const makeTool = (
  name: NetworkWave1ToolName,
  description: string,
  properties: Record<string, unknown>,
  required?: readonly string[],
): ProviderTool => ({
  name,
  description,
  inputSchema: { type: 'object', properties, ...(required ? { required: [...required] } : {}) },
});

export const SEARCH_ORGANIZATIONS_TOOL = makeTool(
  SEARCH_ORGANIZATIONS_TOOL_NAME,
  'Search Mind Light verified orgs, IRS 990 scout records, and web fallback. Returns ranked matches with onPlatform, sourceTier, action, and citations.',
  {
    ...sProps('query,cause,state,city'),
    orgTypes: A(E(ORG_TYPES)),
    budgetBand: E(BANDS),
    onPlatformOnly: { type: 'boolean' },
    limit: { type: 'number' },
  },
);

export const MANAGE_FUNDER_DATA_ROOM_TOOL = makeTool(
  MANAGE_FUNDER_DATA_ROOM_TOOL_NAME,
  'Inspect or preview the 3-tier Reusable Funder Data Room (public_profile, standard_room, grant_addon) with strict PII scrubbing and optional access-gate check.',
  {
    tier: E(TIERS),
    grantId: S,
    requesterVerificationTier: E(VERIFY_TIERS),
    requesterAccessGrantStatus: E(GRANT_STATUSES),
    requesterActiveGrantIds: A(S),
  },
);

export const DRAFT_WARM_INTRO_TOOL = makeTool(
  DRAFT_WARM_INTRO_TOOL_NAME,
  'Stage a governed, human-in-the-loop Warm Intro draft with zero-signup guest room readiness. Never auto-sends or exposes live tokens before human approval.',
  {
    ...sProps('targetOrgName,targetEmail,targetEin,subject,messageBody'),
    targetOrgType: E(ORG_TYPES),
    ttlHours: { type: 'number' },
  },
  ['targetOrgName', 'targetOrgType', 'subject', 'messageBody'],
);

export const NETWORK_WAVE1_TOOL_SCHEMAS: readonly ProviderTool[] = [
  SEARCH_ORGANIZATIONS_TOOL,
  MANAGE_FUNDER_DATA_ROOM_TOOL,
  DRAFT_WARM_INTRO_TOOL,
];

const fail = (error: string): ReadToolResult => ({ ok: false, payload: { error }, retrieved: [] });
const asRec = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (o: Record<string, unknown>, k: string): string | undefined =>
  typeof o[k] === 'string' && (o[k] as string).trim() ? (o[k] as string).trim() : undefined;
const pick = <T extends string>(o: Record<string, unknown>, k: string, a: readonly T[]) => {
  const v = str(o, k);
  return v && (a as readonly string[]).includes(v) ? (v as T) : undefined;
};
const strArr = (o: Record<string, unknown>, k: string): string[] | undefined => {
  if (!Array.isArray(o[k])) return undefined;
  const out = (o[k] as unknown[]).filter((x): x is string => typeof x === 'string' && !!x.trim());
  return out.length > 0 ? out.map((x) => x.trim()) : undefined;
};

function orgCite(r: UnifiedOrgSearchResult): { citation: PhilV3Citation; marker: string } {
  if (r.orgType === 'foundation') {
    return { citation: { kind: 'foundation', foundationId: r.id }, marker: `[foundation:${r.id}]` };
  }
  if (r.sourceTier === 'web_fallback' && r.websiteUrl) {
    return {
      citation: { kind: 'web', sourceId: r.id, url: r.websiteUrl, title: r.name },
      marker: `[web:${r.id}]`,
    };
  }
  const id = r.organizationId ?? r.id;
  return { citation: { kind: 'nonprofit', nonprofitId: id }, marker: `[nonprofit:${id}]` };
}

export async function executeSearchOrganizations(
  args: Record<string, unknown>,
  ports: UnifiedOrgSearchPorts | undefined,
): Promise<ReadToolResult> {
  if (!ports) return fail('Organization search port is not configured for this runtime.');
  const o = asRec(args);
  const orgTypes = strArr(o, 'orgTypes')?.filter((t): t is OrgStakeholderType =>
    (ORG_TYPES as readonly string[]).includes(t),
  );
  const limitRaw = typeof o.limit === 'number' && Number.isFinite(o.limit) ? o.limit : 15;
  const query: UnifiedOrgSearchQuery = {
    query: str(o, 'query'),
    orgTypes: orgTypes?.length ? orgTypes : undefined,
    cause: str(o, 'cause'),
    state: str(o, 'state'),
    city: str(o, 'city'),
    budgetBand: pick(o, 'budgetBand', BANDS),
    onPlatformOnly: o.onPlatformOnly === true,
    limit: Math.min(25, Math.max(1, Math.floor(limitRaw))),
  };
  const res = await runUnifiedOrgSearch(query, ports);
  const retrieved: RetrievedSource[] = [];
  const results = res.results.map((item) => {
    const { citation, marker } = orgCite(item);
    const snippet = `${marker} ${item.name} (${item.orgType}, ${item.sourceTier}, action=${item.action})`;
    retrieved.push({
      label: SEARCH_ORGANIZATIONS_TOOL_NAME,
      snippet: snippet.slice(0, 280),
      citation,
      untrusted: item.sourceTier === 'web_fallback' ? true : undefined,
    });
    return { ...item, citationMarker: marker };
  });
  const { totalBeforeLimit, usedWebFallback, tierCounts } = res;
  return {
    ok: true,
    payload: { count: results.length, totalBeforeLimit, usedWebFallback, tierCounts, results },
    retrieved,
  };
}

export async function executeManageFunderDataRoom(
  args: Record<string, unknown>,
  nonprofitId: string | null,
  loadState: NetworkWave1Ports['loadFunderDataRoom'],
): Promise<ReadToolResult> {
  if (!nonprofitId) return fail('An active nonprofit workspace is required for funder data room.');
  if (!loadState) return fail('Funder data room loader port is not configured for this runtime.');
  const state = await loadState(nonprofitId);
  if (!state) return fail('No governed organization record found for funder data room.');
  const o = asRec(args);
  const tier: DataRoomTier = pick(o, 'tier', TIERS) ?? 'standard_room';
  const grantId = str(o, 'grantId') ?? null;
  const projected = projectFunderDataRoom(state.record, tier, grantId);
  const reqTier = pick(o, 'requesterVerificationTier', VERIFY_TIERS);
  const accessDecision = reqTier
    ? evaluateDataRoomAccess({
        requestedTier: tier,
        roomConfig: state.config,
        requestedGrantId: grantId,
        requester: {
          verificationTier: reqTier,
          accessGrantStatus: pick(o, 'requesterAccessGrantStatus', GRANT_STATUSES),
          activeApprovedGrantIds: strArr(o, 'requesterActiveGrantIds'),
        },
      })
    : null;
  const posture = {
    public_profile: { enabled: state.config.publicProfileEnabled },
    standard_room: {
      enabled: state.config.standardRoomEnabled,
      autoApproveVerifiedFunders: state.config.autoApproveVerifiedFunders,
    },
    grant_addon: { availableGrantCount: state.record.grants?.length ?? 0 },
  };
  const snippet = `[nonprofit:${state.record.org.id}] Funder Data Room (${tier}): public=${state.config.publicProfileEnabled}, standard=${state.config.standardRoomEnabled}, programs=${projected.programs.length}`;
  return {
    ok: true,
    payload: {
      posture,
      requestedTier: tier,
      projected,
      accessDecision,
      confidentialityGuaranteed: true,
    },
    retrieved: [
      {
        label: MANAGE_FUNDER_DATA_ROOM_TOOL_NAME,
        snippet,
        citation: {
          kind: 'nonprofit',
          nonprofitId: state.record.org.id,
          field: 'funder_data_room',
        },
      },
    ],
  };
}

export async function executeDraftWarmIntro(
  args: Record<string, unknown>,
  nonprofitId: string | null,
  ports: Pick<NetworkWave1Ports, 'stageWarmIntroDraft' | 'now'>,
): Promise<ReadToolResult> {
  if (!nonprofitId) return fail('An active nonprofit workspace is required to draft a warm intro.');
  const o = asRec(args);
  const targetOrgName = str(o, 'targetOrgName');
  const targetOrgType = pick(o, 'targetOrgType', ORG_TYPES);
  const subject = str(o, 'subject');
  const messageBody = str(o, 'messageBody');
  const targetEmail = str(o, 'targetEmail') ?? null;
  const targetEin = str(o, 'targetEin') ?? null;
  if (!targetOrgName || !targetOrgType || !subject || !messageBody) {
    return fail('targetOrgName, targetOrgType, subject, and messageBody are required.');
  }
  if (targetEmail && !EMAIL_RE.test(targetEmail)) {
    return fail('targetEmail must be a valid email address when provided.');
  }
  const rawTtl = typeof o.ttlHours === 'number' && Number.isFinite(o.ttlHours) ? o.ttlHours : 168;
  const { tokenHash, tokenPrefix, expiresAt } = await generateWarmIntroToken({
    ttlHours: Math.min(720, Math.max(1, Math.floor(rawTtl))),
    now: ports.now?.(),
  });
  const status: WarmIntroStatus = 'draft';
  const draft = { targetOrgName, targetOrgType, targetEin, targetEmail, subject, messageBody };
  const baseDraft: Omit<StagedWarmIntroDraftRecord, 'draftId'> = {
    nonprofitId,
    ...draft,
    status,
    tokenHash,
    tokenPrefix,
    expiresAt,
  };
  const persisted = ports.stageWarmIntroDraft ? await ports.stageWarmIntroDraft(baseDraft) : null;
  const guestRoomReadiness = {
    ready: true,
    tokenPrefix,
    tokenHash,
    expiresAt,
    tokenRedactedUntilApproval: true,
  };
  return {
    ok: true,
    payload: {
      draftId: persisted?.draftId ?? null,
      status,
      requiresHumanApproval: true,
      autoSent: false,
      approvalGate: 'human_review_required',
      canTransitionToSent: canTransitionWarmIntroStatus(status, 'sent'),
      draft,
      guestRoomReadiness,
    },
    retrieved: [
      {
        label: DRAFT_WARM_INTRO_TOOL_NAME,
        snippet: `Staged Warm Intro draft for ${targetOrgName} (${targetOrgType}) awaiting human approval.`,
        citation: { kind: 'nonprofit', nonprofitId, field: 'warm_intro_draft' },
      },
    ],
  };
}

export function createNetworkWave1AgentTools(ports: NetworkWave1Ports = {}): AgentReadTool[] {
  const wrap = (tool: ProviderTool, run: AgentReadTool['run']): AgentReadTool => ({
    capabilityName: tool.name,
    tool,
    run,
  });
  return [
    wrap(SEARCH_ORGANIZATIONS_TOOL, (a, _c: ReadToolContext) =>
      executeSearchOrganizations(a, ports.search),
    ),
    wrap(MANAGE_FUNDER_DATA_ROOM_TOOL, (a, c: ReadToolContext) =>
      executeManageFunderDataRoom(a, c.capabilityContext.nonprofitId, ports.loadFunderDataRoom),
    ),
    wrap(DRAFT_WARM_INTRO_TOOL, (a, c: ReadToolContext) =>
      executeDraftWarmIntro(a, c.capabilityContext.nonprofitId, ports),
    ),
  ];
}
