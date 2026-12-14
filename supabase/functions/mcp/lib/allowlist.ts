/**
 * Which registry capabilities an outside agent may call, in v1.
 *
 * An ALLOWLIST, not a filter over the catalog, for the reason
 * `.claude/rules/model-dependence.md` gives for compat shims: a filter fails
 * open on the next capability someone adds. A new capability reaches an outside
 * agent only when someone writes its name here and a reviewer reads that line.
 *
 * The v1 bounds were decided on 2026-10-06: reads only (staging writes for
 * approval is MCP-02), and NO donor data until donor reads run as their own
 * Postgres role (docs/engineering/AGENT_EXECUTION_IDENTITY.md). Team and
 * volunteer rosters and payee-level transactions stay out for the same reason:
 * they are people, and a third-party model is about to read them.
 *
 * Order is the order `tools/list` returns, and it is stable on purpose: the
 * 2026-07-28 spec asks for a deterministic list so clients can cache it.
 *
 * No `any`. No em dashes.
 */

import {
  decideRecordAccess,
  isLeadershipRole,
  type RecordKind,
} from '../../../../packages/access/mod.ts';
import {
  CAPABILITY_CATALOG,
  DONOR_PORTAL_EXTENDED_CATALOG,
} from '../../_shared/world-model/registry/catalog.ts';
import type { Capability } from '../../_shared/world-model/registry/types.ts';
import { toMcpToolDefinitions } from '../../_shared/world-model/adapters/mcp.ts';
import { MCP_STAGE_SCOPE } from '../../_shared/philApiAuth.ts';
import { kindForCapability } from '../../_shared/philV3/access/recordKinds.ts';
import {
  defaultCapabilitiesForRole,
  getRelationshipRoleTier,
  isToolAllowedForRelationship,
  VOLUNTEER_ALLOWED_TOOLS,
} from '../../_shared/philV3/toolPacks/relationshipToolGate.ts';
import type { McpCaller } from './caller.ts';
import {
  MCP_MEMORY_READ_CAPABILITIES,
  MCP_PERSONAL_MEMORY_WRITE_CAPABILITIES,
} from './memoryTools.ts';
import { type ServedToolDefinition, stageTools } from './stage.ts';

export const VOLUNTEER_DISCOVERY_CAPABILITY = 'discover_volunteer_opportunities' as const;
const SELF_SCOPED_SUPPORTER = new Set([
  'list_my_donations',
  'list_my_tax_receipts',
  'list_supported_org_updates',
  'prepare_giving_link',
]);
const hasVolDiscovery = (cat: readonly Capability[]) =>
  cat.some(
    (c) =>
      c.name === VOLUNTEER_DISCOVERY_CAPABILITY &&
      c.access === 'read' &&
      c.scope !== 'staff' &&
      c.domain !== 'donors',
  );

const DEFAULT_READ_CATALOG: readonly Capability[] = [
  ...CAPABILITY_CATALOG,
  ...MCP_MEMORY_READ_CAPABILITIES,
];
const DEFAULT_SUPPORTER_CATALOG: readonly Capability[] = [
  ...DONOR_PORTAL_EXTENDED_CATALOG,
  ...MCP_MEMORY_READ_CAPABILITIES,
];

export const MCP_V1_READ_CAPABILITIES = [
  // Grants, awards and what each award funds.
  'list_open_grants',
  'list_grant_applications',
  'list_awarded_grants',
  'list_grant_allocations',
  // Compliance, filings and reporting readiness.
  'get_compliance_posture',
  'get_reporting_readiness',
  'get_verification_status',
  'list_verification_attestations',
  // Programs.
  'list_active_programs',
  'get_program_detail',
  'list_program_artifacts',
  'list_program_campaigns',
  // Finance summaries, never individual payee lines.
  'get_burn_summary',
  'get_board_money_pack',
  'list_budgets',
  'list_funds',
  'get_program_cost_snapshot',
  // What is waiting on a person.
  'list_open_work_items',
  // Shared organizational memory (active organization-scoped facts, never private or donor data).
  'recall_org_memory',
  'recall_personal_memory',
  // Public discovery.
  'search_nonprofits',
  'get_nonprofit_profile',
  ...(hasVolDiscovery(CAPABILITY_CATALOG) ? [VOLUNTEER_DISCOVERY_CAPABILITY] : []),
  // The World Lens (WL-03, 2026-10-12): global indicators keyed on ISO-3 and
  // p-codes, who works where, and the camera verb. Public, read-only, and every
  // result carries a `receipt` (source, series, places, year, count) so a client
  // can print how the number was got. No organization data beyond the public
  // directory ever leaves through these.
  'world_indicator',
  'world_rank',
  'world_places_where',
  'world_who_works_here',
  'map_focus',
] as const;

/** Domains no v1 tool may belong to, checked so a mislabeled entry cannot slip in. */
const EXCLUDED_DOMAINS: ReadonlySet<string> = new Set(['donors']);

/**
 * Resolve the allowlist against the catalog, or throw naming the first entry
 * that cannot be served. A missing name means a capability was renamed or
 * removed; serving the rest would hand clients a list that is quietly short,
 * which is the failure `adapters/mcp.ts` already refuses to commit.
 */
export function resolveAllowlist(
  names: readonly string[] = MCP_V1_READ_CAPABILITIES,
  catalog: readonly Capability[] = DEFAULT_READ_CATALOG,
): Capability[] {
  return names.map((name) => {
    const cap = catalog.find((c) => c.name === name);
    if (!cap) throw new Error(`MCP allowlist names '${name}', which is not in the catalog`);
    if (cap.access !== 'read') throw new Error(`MCP v1 is read-only; '${name}' writes`);
    if (cap.scope === 'staff') throw new Error(`'${name}' is staff-only`);
    if (EXCLUDED_DOMAINS.has(cap.domain)) {
      throw new Error(`'${name}' is in the ${cap.domain} domain, which v1 excludes`);
    }
    return cap;
  });
}

export type ServedTools = {
  capabilities: ReadonlyMap<string, Capability>;
  definitions: ServedToolDefinition[];
};

const EMPTY_SERVED_TOOLS: ServedTools = { capabilities: new Map(), definitions: [] };

const PUBLIC_DISCOVERY_WORLD: readonly string[] = [
  ...'search_nonprofits,get_nonprofit_profile'.split(','),
  ...(hasVolDiscovery(CAPABILITY_CATALOG) ? [VOLUNTEER_DISCOVERY_CAPABILITY] : []),
  ...'world_indicator,world_rank,world_places_where,world_who_works_here,map_focus'.split(','),
];

export const MCP_SUPPORTER_READ_CAPABILITIES: readonly string[] = [
  ...'list_my_donations,list_my_tax_receipts,list_supported_org_updates,prepare_giving_link'.split(
    ',',
  ),
  ...PUBLIC_DISCOVERY_WORLD,
  'recall_personal_memory',
];

export const MCP_VOLUNTEER_PUBLIC_CAPABILITIES: readonly string[] = [
  ...PUBLIC_DISCOVERY_WORLD.slice(0, hasVolDiscovery(CAPABILITY_CATALOG) ? 3 : 2),
  'prepare_giving_link',
  ...PUBLIC_DISCOVERY_WORLD.slice(hasVolDiscovery(CAPABILITY_CATALOG) ? 3 : 2),
  'recall_personal_memory',
];

export const MCP_VOLUNTEER_READ_CAPABILITIES: readonly string[] = [
  'list_active_programs',
  'get_program_detail',
  ...MCP_VOLUNTEER_PUBLIC_CAPABILITIES,
];

function withDynamicVol(
  base: readonly string[],
  catalog: readonly Capability[],
): readonly string[] {
  if (!hasVolDiscovery(catalog) || base.includes(VOLUNTEER_DISCOVERY_CAPABILITY)) return base;
  const idx = base.indexOf('get_nonprofit_profile');
  return idx < 0
    ? [...base, VOLUNTEER_DISCOVERY_CAPABILITY]
    : [...base.slice(0, idx + 1), VOLUNTEER_DISCOVERY_CAPABILITY, ...base.slice(idx + 1)];
}

export function resolveSupporterAllowlist(
  names?: readonly string[],
  catalog: readonly Capability[] = DEFAULT_SUPPORTER_CATALOG,
): Capability[] {
  const effective = names ?? withDynamicVol(MCP_SUPPORTER_READ_CAPABILITIES, catalog);
  return effective.map((name) => {
    const cap = catalog.find((c) => c.name === name);
    if (!cap) throw new Error(`MCP supporter allowlist names '${name}', which is not in catalog`);
    if (cap.access !== 'read') throw new Error(`MCP supporter read list cannot write: '${name}'`);
    if (cap.scope !== 'public') throw new Error(`'${name}' is not public-scoped`);
    if (EXCLUDED_DOMAINS.has(cap.domain) && !SELF_SCOPED_SUPPORTER.has(cap.name)) {
      throw new Error(`'${name}' is an org-CRM donor capability excluded from supporter MCP`);
    }
    return cap;
  });
}

function buildServed(caps: readonly Capability[], readOnlyHint: boolean): ServedTools {
  return {
    capabilities: new Map(caps.map((c) => [c.name, c])),
    definitions: toMcpToolDefinitions(caps).map((tool) => ({
      ...tool,
      annotations: {
        readOnlyHint,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    })),
  };
}

let cached: ServedTools | null = null;
let cachedPersonalWrites: ServedTools | null = null;

/** The served tool set, built once per isolate from the declarations. */
export function servedTools(): ServedTools {
  if (!cached) cached = buildServed(resolveAllowlist(), true);
  return cached;
}

export function personalMemoryWriteTools(): ServedTools {
  if (!cachedPersonalWrites)
    cachedPersonalWrites = buildServed(MCP_PERSONAL_MEMORY_WRITE_CAPABILITIES, false);
  return cachedPersonalWrites;
}

function mergeCat(
  primary: readonly Capability[] | undefined,
  fallback: readonly Capability[],
): readonly Capability[] {
  if (!primary) return fallback;
  const seen = new Set(primary.map((c) => c.name));
  return [...primary, ...fallback.filter((c) => !seen.has(c.name))];
}

function inferDeniedKinds(caller: McpCaller): readonly RecordKind[] {
  if (caller.deniedRecordKinds) return caller.deniedRecordKinds;
  const role = caller.role?.trim().toLowerCase() ?? '';
  if (!role) return [];
  return decideRecordAccess({
    resolved: true,
    isPlatformAdmin: false,
    isOwner: role === 'owner' || role === 'founder',
    isOrgAdmin: isLeadershipRole(role),
    team: {
      role,
      capabilities: caller.capabilities ?? defaultCapabilitiesForRole(role),
      allowedTabs: caller.allowedTabs ?? null,
    },
  }).denied;
}

export function isStageAllowedForCaller(toolName: string, caller: McpCaller): boolean {
  const role = (caller.role ?? '').trim().toLowerCase();
  if (caller.callerScope === 'donor_portal' || role === 'donor') return false;
  if (!role) return true;
  const tier = getRelationshipRoleTier(role);
  if (tier >= 5) return false;
  if (role === 'board_member') return toolName === 'propose_org_memory';
  if (toolName === 'propose_org_memory') return tier <= 4;
  return isToolAllowedForRelationship(toolName, { role, roleTier: tier, callerScope: 'workspace' });
}

export function servedToolsForCaller(caller: McpCaller, customCatalog?: readonly Capability[]) {
  const canStage = caller.scopes.includes(MCP_STAGE_SCOPE);
  const role = (caller.role ?? '').trim().toLowerCase();
  if (caller.kind === 'api_key' && !role && !caller.callerScope && !customCatalog) {
    return {
      reads: servedTools(),
      personalWrites: EMPTY_SERVED_TOOLS,
      stages: canStage ? stageTools() : EMPTY_SERVED_TOOLS,
    };
  }
  if (caller.callerScope === 'donor_portal' || role === 'donor') {
    const cat = mergeCat(customCatalog, DEFAULT_SUPPORTER_CATALOG);
    return {
      reads: buildServed(resolveSupporterAllowlist(undefined, cat), true),
      personalWrites: personalMemoryWriteTools(),
      stages: EMPTY_SERVED_TOOLS,
    };
  }
  const cat = mergeCat(customCatalog, DEFAULT_READ_CATALOG);
  if (role && getRelationshipRoleTier(role) >= 5) {
    const base =
      caller.orgAgentSwitchEnabled === false
        ? MCP_VOLUNTEER_PUBLIC_CAPABILITIES
        : MCP_VOLUNTEER_READ_CAPABILITIES.filter(
            (n) =>
              (MCP_VOLUNTEER_PUBLIC_CAPABILITIES as readonly string[]).includes(n) ||
              VOLUNTEER_ALLOWED_TOOLS.has(n),
          );
    return {
      reads: buildServed(resolveAllowlist(withDynamicVol(base, cat), cat), true),
      personalWrites: personalMemoryWriteTools(),
      stages: EMPTY_SERVED_TOOLS,
    };
  }
  const allCaps = resolveAllowlist(withDynamicVol(MCP_V1_READ_CAPABILITIES, cat), cat);
  const denied = inferDeniedKinds(caller);
  const caps = role
    ? allCaps.filter((c) => {
        if (c.scope === 'public') return true;
        const k = kindForCapability(c);
        if (k && denied.includes(k)) return false;
        return isToolAllowedForRelationship(c.name, {
          role,
          capabilities: caller.capabilities ?? defaultCapabilitiesForRole(role),
          allowedTabs: caller.allowedTabs ?? null,
          callerScope: 'workspace',
        });
      })
    : allCaps;
  const allStages = stageTools();
  const stageDefs = canStage
    ? allStages.definitions.filter((d) => isStageAllowedForCaller(d.name, caller))
    : [];
  const stageCaps = new Map(
    stageDefs
      .map((d) => [d.name, allStages.capabilities.get(d.name)] as const)
      .filter((e): e is readonly [string, Capability] => e[1] !== undefined),
  );
  return {
    reads: buildServed(caps, true),
    personalWrites:
      caller.kind === 'oauth' || Boolean(role) ? personalMemoryWriteTools() : EMPTY_SERVED_TOOLS,
    stages: canStage ? { capabilities: stageCaps, definitions: stageDefs } : EMPTY_SERVED_TOOLS,
  };
}
