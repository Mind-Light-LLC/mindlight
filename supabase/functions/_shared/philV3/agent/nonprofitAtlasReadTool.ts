/**
 * Global Nonprofit Atlas read tool for the Phil aware agent loop.
 */
import type { ProviderTool } from '../providers/types.ts';
import {
  ATLAS_OPERATING_SCALES,
  atlasSourceLabel,
  NONPROFIT_ATLAS_CAPS,
  nonprofitAtlasCitation,
  type NonprofitAtlasHit,
  type NonprofitAtlasPort,
} from '../skills/nonprofitAtlas.io.ts';
import {
  inferDeterministicBudgetTier,
  PHIL_V4_ENGINE_VERSION,
  type PhilV4EnginePort,
  type PhilV4EnrichedHit,
} from '../skills/philV4Engine.io.ts';
import type { AgentReadTool, ReadToolContext, ReadToolResult, RetrievedSource } from './types.ts';

export const NONPROFIT_ATLAS_READ_TOOL_NAME = 'search_nonprofit_atlas' as const;
const BUDGET_TIERS = ['micro', 'small', 'medium', 'large', 'major'];

const ATLAS_TOOL: ProviderTool = {
  name: NONPROFIT_ATLAS_READ_TOOL_NAME,
  description:
    'Search the global Nonprofit Atlas (US IRS BMF, UK CCEW, and enriched community organizations) ' +
    'by name, mission, EIN, geography, operating scale, budget tier, or direct-service focus. ' +
    'Cite facts with [nonprofit:<id>]. The snippet also shows [nonprofit_atlas:<id>] for the same row.',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Search query (name, mission, issue, or peer topic).' },
      ein: { type: 'string', description: 'Optional US EIN.' },
      country: { type: 'string', description: 'Optional ISO country code (e.g. US, GB).' },
      state: { type: 'string', description: 'Optional state or province code (e.g. CA, NY).' },
      operatingScale: { type: 'string', enum: [...ATLAS_OPERATING_SCALES] },
      estimatedBudgetTier: { type: 'string', enum: BUDGET_TIERS },
      isDirectService: { type: 'boolean' },
    },
    required: ['query'],
  },
};

const readOptStr = (obj: Record<string, unknown>, key: string): string | undefined =>
  typeof obj[key] === 'string' && (obj[key] as string).trim().length > 0
    ? (obj[key] as string).trim()
    : undefined;

function enrichRawHit(hit: NonprofitAtlasHit): PhilV4EnrichedHit {
  const inf = inferDeterministicBudgetTier({
    revenueUsd: hit.revenue,
    irsIncomeCd: hit.dataSources['irs_income_cd'] ?? null,
    irsAssetCd: hit.dataSources['irs_asset_cd'] ?? null,
    irsFilingReqCd: hit.dataSources['irs_filing_req_cd'] ?? null,
  });
  return {
    ...hit,
    estimatedBudgetTier: hit.estimatedBudgetTier.trim() || inf.estimatedBudgetTier,
    estimatedStaffTier: hit.estimatedStaffTier.trim() || inf.estimatedStaffTier,
    inferredBudgetTier: inf.estimatedBudgetTier,
    inferredStaffTier: inf.estimatedStaffTier,
    scaleSource: inf.scaleSource,
    scaleRationale: inf.rationale,
  };
}

const hitToPayload = (hit: PhilV4EnrichedHit): Record<string, unknown> => ({
  ...hit,
  id: hit.nonprofitId,
  citationMarker: `[nonprofit:${hit.nonprofitId}]`,
  registrationType: hit.ein.trim()
    ? 'US_EIN'
    : hit.registrationNumber.trim()
      ? 'INTL_CHARITY'
      : 'UNREGISTERED',
  estimatedBudgetTier: hit.estimatedBudgetTier || hit.inferredBudgetTier,
  estimatedStaffTier: hit.estimatedStaffTier || hit.inferredStaffTier,
});

const hitToSource = (hit: PhilV4EnrichedHit): RetrievedSource => ({
  label: NONPROFIT_ATLAS_READ_TOOL_NAME,
  snippet: `[nonprofit_atlas:${hit.nonprofitId}] ${atlasSourceLabel(hit)}: ${hit.summarySnippet}`
    .trim()
    .slice(0, 280),
  citation: nonprofitAtlasCitation(hit),
});

export function createNonprofitAtlasReadTool(
  port: PhilV4EnginePort | NonprofitAtlasPort,
): AgentReadTool {
  return {
    tool: ATLAS_TOOL,
    capabilityName: NONPROFIT_ATLAS_READ_TOOL_NAME,
    async run(args: Record<string, unknown>, _ctx?: ReadToolContext): Promise<ReadToolResult> {
      const obj = typeof args === 'object' && args !== null && !Array.isArray(args) ? args : {};
      const cohortQuery = {
        query: readOptStr(obj, 'query')?.slice(0, NONPROFIT_ATLAS_CAPS.queryMax),
        ein: readOptStr(obj, 'ein'),
        country: readOptStr(obj, 'country'),
        state: readOptStr(obj, 'state'),
        operatingScale: readOptStr(obj, 'operatingScale'),
        estimatedBudgetTier: readOptStr(obj, 'estimatedBudgetTier'),
        isDirectService: typeof obj.isDirectService === 'boolean' ? obj.isDirectService : undefined,
      };
      if (Object.values(cohortQuery).every((v) => v === undefined)) {
        return {
          ok: true,
          payload: { note: 'No query or filter given.', hits: [] },
          retrieved: [],
        };
      }
      const hits = await (
        'runTurn' in port
          ? port.runTurn({ cohortQuery }).then((r) => r.hits)
          : port.retrieve(cohortQuery).then((r) => r.map(enrichRawHit))
      ).catch(() => [] as readonly PhilV4EnrichedHit[]);
      const bounded = hits.slice(0, NONPROFIT_ATLAS_CAPS.topKMax);
      return {
        ok: true,
        payload: {
          count: bounded.length,
          engineVersion: PHIL_V4_ENGINE_VERSION,
          hits: bounded.map(hitToPayload),
        },
        retrieved: bounded.map(hitToSource),
      };
    },
  };
}
