/**
 * The REST route table for `/api/v1`. Every GET names exactly one capability
 * from the MCP v1 read allowlist; the REST door adds no capability of its own.
 * Mirrors the draft spec (openapi-v1.yaml, draft 1). A route whose capability
 * the caller is not served still answers through the MCP handler's refusal,
 * so this table cannot widen what a credential may read.
 *
 * No `any`. No em dashes.
 */

export type ParamType = 'string' | 'integer' | 'number' | 'boolean';

export type ParamSpec = {
  name: string;
  type: ParamType;
  /** Query parameters are optional; path parameters are always present. */
  in: 'query' | 'path';
};

export type RestRoute = {
  method: 'GET' | 'POST';
  /** Path under /api/v1, with `{name}` for a path parameter. */
  path: string;
  /** The capability (MCP tool) this route calls, or a built-in. */
  capability: string;
  params: readonly ParamSpec[];
};

/** Built-in route names: not capabilities, never sent to the registry by name. */
export const ME_ROUTE = '__me';
export const PROPOSE_ROUTE = '__propose';

const q = (name: string, type: ParamType = 'string'): ParamSpec => ({ name, type, in: 'query' });
const p = (name: string): ParamSpec => ({ name, type: 'string', in: 'path' });
const LIMIT = q('limit', 'integer');
const MEMORY = [q('query'), q('memory_type'), q('domain_tag'), LIMIT];

const get = (path: string, capability: string, params: ParamSpec[] = []): RestRoute => ({
  method: 'GET',
  path,
  capability,
  params,
});

export const REST_ROUTES: readonly RestRoute[] = [
  get('/me', ME_ROUTE),
  { method: 'POST', path: '/proposals', capability: PROPOSE_ROUTE, params: [] },
  get('/grant-applications', 'list_grant_applications', [
    q('statusScope'),
    q('applicationId'),
    q('funder'),
    LIMIT,
  ]),
  get('/grants/awarded', 'list_awarded_grants', [LIMIT]),
  get('/grant-allocations', 'list_grant_allocations', [q('grant_id'), LIMIT]),
  get('/compliance/posture', 'get_compliance_posture', [q('domain'), q('status')]),
  get('/compliance/reporting-readiness', 'get_reporting_readiness'),
  get('/verification', 'get_verification_status'),
  get('/verification/attestations', 'list_verification_attestations', [LIMIT]),
  get('/programs', 'list_active_programs', [LIMIT, q('query'), q('includeAllStatuses', 'boolean')]),
  get('/programs/{programId}', 'get_program_detail', [p('programId')]),
  get('/programs/{programId}/artifacts', 'list_program_artifacts', [p('programId'), LIMIT]),
  get('/programs/{programId}/campaigns', 'list_program_campaigns', [p('programId')]),
  get('/finance/burn', 'get_burn_summary'),
  get('/finance/board-pack', 'get_board_money_pack', [q('windowDays', 'integer')]),
  get('/finance/budgets', 'list_budgets', [LIMIT]),
  get('/finance/funds', 'list_funds', [LIMIT]),
  get('/finance/program-costs', 'get_program_cost_snapshot', [q('window_days', 'integer')]),
  get('/work-items', 'list_open_work_items', [LIMIT]),
  get('/memory/organization', 'recall_org_memory', MEMORY),
  get('/memory/me', 'recall_personal_memory', MEMORY),
  get('/public/nonprofits', 'search_nonprofits', [q('query'), LIMIT]),
  get('/public/nonprofits/{nonprofit_id}', 'get_nonprofit_profile', [p('nonprofit_id')]),
  get('/public/volunteer-opportunities', 'discover_volunteer_opportunities', [
    q('query'),
    q('city'),
    q('state'),
    q('isVirtual', 'boolean'),
    q('category'),
    q('skill'),
    q('nonprofitId'),
    q('includeFull', 'boolean'),
    LIMIT,
  ]),
  get('/public/world/indicators/{code}', 'world_indicator', [
    p('code'),
    q('places'),
    q('year', 'integer'),
  ]),
  get('/public/world/indicators/{code}/rank', 'world_rank', [
    p('code'),
    q('order'),
    LIMIT,
    q('adminLevel', 'integer'),
    q('year', 'integer'),
  ]),
  get('/public/world/indicators/{code}/places', 'world_places_where', [
    p('code'),
    q('op'),
    q('threshold', 'number'),
    q('adminLevel', 'integer'),
    q('year', 'integer'),
  ]),
  get('/public/world/places/{place}/organizations', 'world_who_works_here', [
    p('place'),
    q('cause'),
    LIMIT,
  ]),
];

/**
 * The path under v1. Accepts `/api/v1/x` (mindlight.studio/api/v1 and
 * api.mindlight.studio/v1 both reach the function this way), the direct
 * `/functions/v1/api/v1/x`, a bare `/v1/x`, and a trailing slash.
 */
const PREFIX = /^(?:\/functions\/v1)?(?:\/api)?\/v1(\/.*)?$/;

export function pathUnderV1(pathname: string): string | null {
  const match = PREFIX.exec(pathname);
  if (!match) return null;
  const rest = (match[1] ?? '/').replace(/\/+$/, '');
  return rest.length === 0 ? '/' : rest;
}

export type RouteMatch =
  | { kind: 'found'; route: RestRoute; pathParams: Record<string, string> }
  | { kind: 'method_not_allowed'; allow: string[] }
  | { kind: 'not_found' };

function matchPattern(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split('/');
  const got = path.split('/');
  if (want.length !== got.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i += 1) {
    const w = want[i];
    if (w.startsWith('{') && w.endsWith('}')) {
      let value: string;
      try {
        value = decodeURIComponent(got[i]);
      } catch {
        return null;
      }
      if (value.length === 0) return null;
      params[w.slice(1, -1)] = value;
    } else if (w !== got[i]) {
      return null;
    }
  }
  return params;
}

export function matchRoute(
  method: string,
  path: string,
  routes: readonly RestRoute[] = REST_ROUTES,
): RouteMatch {
  const allow: string[] = [];
  for (const route of routes) {
    const params = matchPattern(route.path, path);
    if (!params) continue;
    if (route.method === method) return { kind: 'found', route, pathParams: params };
    allow.push(route.method);
  }
  return allow.length > 0 ? { kind: 'method_not_allowed', allow } : { kind: 'not_found' };
}
