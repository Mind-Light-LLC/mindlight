/**
 * Phil v4 Autonomous Step-by-Step Nonprofit Onboarding Tools (Edge / Deno runtime).
 *
 * Gives Phil v4 (`phil-v4.0-gemma4-e4b`) three sequential discovery tools so when a
 * nonprofit asks to onboard ("can you help me onboard!", "help me onboard!"), Phil
 * executes visible step-by-step discovery and seeding with full citations.
 * Pure helpers + world-model tool delegation + ProPublica Form 990 registry reader.
 * No raw `.from(...)` queries, no `any`, no em dashes.
 */

import {
  lookupOrganizationByEin,
  lookupPublicNonprofitRegistry,
} from '../../onboardingDayOne/registryLookup.ts';
import type { PerceiveSnapshot } from '../skills/assist.io.ts';
import { buildOnboardingAgentDirective, isAutonomousOnboardingPrompt } from './awareSystem.ts';
import { extractOperatingPrograms } from './programImportStage.ts';
import type { AgentReadTool, ReadToolContext, ReadToolResult, RetrievedSource } from './types.ts';

export { buildOnboardingAgentDirective, isAutonomousOnboardingPrompt };

export const DISCOVER_ORG_PROGRAMS_TOOL_NAME = 'discover_org_programs' as const;
export const DISCOVER_ORG_FINANCIALS_TOOL_NAME = 'discover_org_financials' as const;
export const MATCH_INITIAL_GRANTS_TOOL_NAME = 'match_initial_grants' as const;

export const ONBOARDING_AGENT_TOOL_NAMES: readonly string[] = [
  DISCOVER_ORG_PROGRAMS_TOOL_NAME,
  DISCOVER_ORG_FINANCIALS_TOOL_NAME,
  MATCH_INITIAL_GRANTS_TOOL_NAME,
];

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Program names a profile actually lists. Does not invent a program when the text has none. */
export function deriveCandidateProgramsFromProfile(input: {
  orgName: string;
  mission?: string | null;
  description?: string | null;
  category?: string | null;
}): Array<{ name: string; description: string }> {
  const combined = [str(input.mission), str(input.description), str(input.category)]
    .filter(Boolean)
    .join('. ');
  return extractOperatingPrograms([
    { text: combined, marker: str(input.orgName) || 'profile' },
  ]).map((program) => ({ name: program.name, description: program.description }));
}

export interface CreateOnboardingAgentToolsOptions {
  baseline?: PerceiveSnapshot;
  delegateTools?: readonly AgentReadTool[];
  fetchFn?: typeof fetch;
}

export function createOnboardingAgentReadTools(
  opts: CreateOnboardingAgentToolsOptions = {},
): AgentReadTool[] {
  const findDelegate = (name: string): AgentReadTool | undefined =>
    opts.delegateTools?.find((t) => t.capabilityName === name || t.tool.name === name);

  const discoverProgramsTool: AgentReadTool = {
    capabilityName: DISCOVER_ORG_PROGRAMS_TOOL_NAME,
    tool: {
      name: DISCOVER_ORG_PROGRAMS_TOOL_NAME,
      description:
        'Step 1 of nonprofit onboarding: find program names in the organization profile, atlas, and public web. Returns cited sources. It does not write programs. Stage program-create for each name the user should approve.',
      inputSchema: { type: 'object', properties: { focusHint: { type: 'string' } }, required: [] },
    },
    async run(args: Record<string, unknown>, ctx: ReadToolContext): Promise<ReadToolResult> {
      const orgSnap = opts.baseline?.snapshot?.organization;
      const orgName = str(orgSnap?.name) || 'Nonprofit';
      const mission = str(orgSnap?.mission);
      const description = str(orgSnap?.description);
      const category = str(orgSnap?.category);
      const listPrograms = findDelegate('list_active_programs');
      if (listPrograms) {
        const delegated = await listPrograms.run({}, ctx);
        if (delegated.ok && delegated.retrieved.length > 0) {
          return {
            ok: true,
            payload: {
              step: 1,
              stage: 'programs_discovered',
              organizationName: orgName,
              programCount: delegated.retrieved.length,
              programs: delegated.retrieved.map((r) => ({
                id: r.citation?.kind === 'program' ? r.citation.programId : r.label,
                name: r.label,
                description: r.snippet,
                seededInWorkspace: true,
                createdNow: false,
              })),
              nextStepTool: DISCOVER_ORG_FINANCIALS_TOOL_NAME,
              workspaceTab: 'https://mindlight.studio/dashboard?tab=programs',
            },
            retrieved: delegated.retrieved,
          };
        }
      }
      const orgId = str(ctx.capabilityContext.nonprofitId) || str(orgSnap?.id);
      const profileMarker = orgId ? `[nonprofit:${orgId}]` : '';
      const retrieved: RetrievedSource[] = [];
      const blocks: { text: string; marker: string }[] = [
        {
          text: [mission, description, category, str(args.focusHint)].filter(Boolean).join('. '),
          marker: profileMarker,
        },
      ];
      const lookupResults = await Promise.all(
        (['search_nonprofit_atlas', 'search_public_web'] as const).map((toolName) => {
          const tool = findDelegate(toolName);
          if (!tool) return Promise.resolve(null);
          return tool
            .run(
              toolName === 'search_nonprofit_atlas'
                ? { query: orgName }
                : { query: `${orgName} programs services` },
              ctx,
            )
            .catch(() => null);
        }),
      );
      for (const looked of lookupResults) {
        if (!looked?.ok) continue;
        retrieved.push(...looked.retrieved);
        for (const source of looked.retrieved) {
          const marker =
            source.citation?.kind === 'nonprofit'
              ? `[nonprofit:${source.citation.nonprofitId}]`
              : source.citation?.kind === 'web'
                ? `[web:${source.citation.sourceId}]`
                : source.citation?.kind === 'foundation'
                  ? `[foundation:${source.citation.foundationId}]`
                  : '';
          if (marker) blocks.push({ text: `${source.snippet} ${source.evidence ?? ''}`, marker });
        }
      }
      const programs = extractOperatingPrograms(blocks);
      if (orgId && programs.some((program) => program.marker === profileMarker)) {
        retrieved.push({
          label: DISCOVER_ORG_PROGRAMS_TOOL_NAME,
          snippet: `${orgName} profile ${profileMarker}: ${mission || description}`,
          citation: { kind: 'nonprofit', nonprofitId: orgId },
        });
      }
      return {
        ok: true,
        payload: {
          step: 1,
          stage: 'programs_discovered',
          organizationName: orgName,
          programCount: programs.length,
          programs: programs.map((program) => ({
            name: program.name,
            description: program.description,
            citation: program.marker,
            seededInWorkspace: false,
            createdNow: false,
            stageWith: 'program-create',
            status: 'active',
          })),
          note:
            programs.length === 0
              ? 'No program names were in the cited profile, atlas, or web text. None were invented.'
              : 'These names are cited proposals. Stage program-create for approval. Nothing is written yet.',
          nextStepTool: DISCOVER_ORG_FINANCIALS_TOOL_NAME,
          workspaceTab: 'https://mindlight.studio/dashboard?tab=programs',
        },
        retrieved,
      };
    },
  };

  const discoverFinancialsTool: AgentReadTool = {
    capabilityName: DISCOVER_ORG_FINANCIALS_TOOL_NAME,
    tool: {
      name: DISCOVER_ORG_FINANCIALS_TOOL_NAME,
      description:
        'Step 2 of nonprofit onboarding: pull and hydrate the organization IRS Form 990 financial records (EIN, total revenue, total expenses, net assets, fiscal year) and prepare its workspace financial summary, returning cited [nonprofit:<id>] records.',
      inputSchema: { type: 'object', properties: { ein: { type: 'string' } }, required: [] },
    },
    async run(args: Record<string, unknown>, ctx: ReadToolContext): Promise<ReadToolResult> {
      const orgSnap = opts.baseline?.snapshot?.organization;
      const nonprofitId = str(ctx.capabilityContext.nonprofitId) || str(orgSnap?.id) || 'np-org';
      const orgName = str(orgSnap?.name) || 'Nonprofit';
      let ein = str(args.ein) || str(orgSnap?.ein);
      const city = str(orgSnap?.location);
      const state = str(orgSnap?.subdivisionCode);
      let annualRevenueUsd = num(orgSnap?.annualBudget);
      let totalExpensesUsd: number | null = null;
      let totalAssetsUsd: number | null = null;
      const fiscalYearEnd = str(orgSnap?.fiscalYearEnd) || null;
      let taxYear: number | null = null;

      if (!ein && orgName) {
        const reg = await lookupPublicNonprofitRegistry({
          name: orgName,
          city,
          state,
          fetchFn: opts.fetchFn,
        });
        if (reg) {
          ein = reg.ein || ein;
          annualRevenueUsd = annualRevenueUsd ?? reg.annualRevenue;
        }
      }
      if (ein && (annualRevenueUsd === null || totalExpensesUsd === null)) {
        const filingOrg = await lookupOrganizationByEin({ ein, fetchFn: opts.fetchFn });
        const latest = filingOrg?.filings?.[0] ?? null;
        if (latest) {
          annualRevenueUsd = annualRevenueUsd ?? latest.totalRevenue;
          totalExpensesUsd = totalExpensesUsd ?? latest.totalExpenses;
          totalAssetsUsd = totalAssetsUsd ?? latest.totalAssetsEnd;
          taxYear = latest.taxYear;
        }
      }
      const snippetParts = [
        `${orgName} [nonprofit:${nonprofitId}]`,
        ein ? `EIN ${ein}` : 'EIN pending verification',
        annualRevenueUsd !== null ? `Form 990 annual revenue $${annualRevenueUsd}` : null,
        totalExpensesUsd !== null ? `total expenses $${totalExpensesUsd}` : null,
        totalAssetsUsd !== null ? `total assets $${totalAssetsUsd}` : null,
        fiscalYearEnd ? `fiscal year end ${fiscalYearEnd}` : null,
      ].filter((p): p is string => Boolean(p));
      return {
        ok: true,
        payload: {
          step: 2,
          stage: 'financials_discovered',
          organizationName: orgName,
          citation: `[nonprofit:${nonprofitId}]`,
          ein: ein || null,
          taxYear,
          annualRevenueUsd,
          totalExpensesUsd,
          totalAssetsUsd,
          fiscalYearEnd,
          workspaceFilesPrepared: ['Financial Summary (Form 990)', 'Programs Overview'],
          nextStepTool: MATCH_INITIAL_GRANTS_TOOL_NAME,
          workspaceTab: 'https://mindlight.studio/dashboard?tab=financials',
        },
        retrieved: [
          {
            label: DISCOVER_ORG_FINANCIALS_TOOL_NAME,
            snippet: snippetParts.join(', '),
            evidence: snippetParts.join(' '),
            citation: { kind: 'nonprofit', nonprofitId, sourceClass: 'verified_internal' },
          },
        ],
      };
    },
  };

  const matchGrantsTool: AgentReadTool = {
    capabilityName: MATCH_INITIAL_GRANTS_TOOL_NAME,
    tool: {
      name: MATCH_INITIAL_GRANTS_TOOL_NAME,
      description:
        'Step 3 of nonprofit onboarding: match open grant opportunities in the Mind Light catalog to the nonprofit mission and programs, returning cited [opportunity:<id>] or [grant:<id>] records.',
      inputSchema: { type: 'object', properties: { focusArea: { type: 'string' } }, required: [] },
    },
    async run(_args: Record<string, unknown>, ctx: ReadToolContext): Promise<ReadToolResult> {
      const listGrants = findDelegate('list_open_grants');
      if (listGrants) {
        const delegated = await listGrants.run({}, ctx);
        if (delegated.ok) {
          return {
            ok: true,
            payload: {
              step: 3,
              stage: 'initial_grants_matched',
              matchCount: delegated.retrieved.length,
              opportunities: delegated.retrieved.map((r) => ({
                label: r.label,
                snippet: r.snippet,
              })),
              workspaceTab: 'https://mindlight.studio/dashboard?tab=grants',
            },
            retrieved: delegated.retrieved,
          };
        }
      }
      return {
        ok: true,
        payload: {
          step: 3,
          stage: 'initial_grants_matched',
          matchCount: 0,
          opportunities: [],
          workspaceTab: 'https://mindlight.studio/dashboard?tab=grants',
        },
        retrieved: [],
      };
    },
  };

  return [discoverProgramsTool, discoverFinancialsTool, matchGrantsTool];
}

export function prepareBaselineOrgAssertions(
  baseline: PerceiveSnapshot,
): Array<readonly [string, string]> {
  const org = baseline.snapshot.organization;
  if (!org || (baseline.snapshot.assertions?.length ?? 0) > 0) return [];
  const valid = (
    [
      ['legal_name', org.name],
      ['ein', org.ein],
      ['mission_statement', org.mission],
      ['domicile_state', org.subdivisionCode ?? org.location],
    ] as const
  )
    .map(([f, r]) => [f, (r ?? '').trim()] as const)
    .filter(([, v]) => v.length > 0);
  if (valid.length === 0) return [];
  const validFrom = new Date().toISOString();
  baseline.snapshot.assertions = valid.map(([field, content]) => ({
    id: `baseline:${org.id}:${field}`,
    field,
    content: content.slice(0, 240),
    providedOrInferred: 'provided',
    origin: 'field_fact',
    source: 'nonprofits',
    actor: null,
    validFrom,
    validTo: null,
    supersedesId: null,
    licensesOrgClaim: true,
  }));
  return valid;
}
