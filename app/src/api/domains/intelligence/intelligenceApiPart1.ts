import api from '@api/client';
import { readActiveByokWirePayload } from '../philPlainModeStore';
import { getDataCensus } from '../dataCensus';
import { requestPhilTextTurn, type PhilTextTurnParams } from './philTextTurn';
import { commitGrantApproval, type CommitGrantApprovalPayload } from './philGrantApproval';
import {
  buildOperationalOrgSnapshot,
  buildOrgInsights,
  resolveCapabilityRoute,
} from '@lib/intelligenceRuntime';
import type { IntelligenceApiGetter } from './intelligenceApiTypes';
import { PHIL_SUPABASE_FUNCTION } from './philSupabaseFunctionNames';
import { resolveClientTimezone } from './philClientTimezone';

function attachActiveByok(
  nonprofitId: string | undefined,
  body: Record<string, unknown>,
): Record<string, unknown> {
  const byok = readActiveByokWirePayload(nonprofitId);
  return byok ? { ...body, byok } : body;
}

export function intelligenceApiMethodsPart1(get: IntelligenceApiGetter) {
  const philChat = (params: {
    nonprofitId: string;
    prompt: string;
    history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
    conversationId?: string | null;
    campaignId?: string | null;
    clientDebugId?: string | null;
    providerHint?: 'anthropic';
    stream?: boolean;
    locale?: string;
    clientTimezone?: string;
    responseLength?: string;
    /** Phil AI tone setting; bounded again at the edge before it reaches a prompt. */
    tone?: string;
    /** Phil AI proactivity setting; bounded at the edge. Never a permission. */
    proactivity?: string;
    /** Dashboard window the turn was sent from; the Edge sanitizes unknown keys. */
    pageContext?: string;
    /** Record open in that window; opaque pointer, sanitized by the Edge. */
    pageEntityId?: string;
    /** Program workspace open for this turn; scopes Phil's per-program reads. */
    programId?: string;
    /**
     * Money row this turn is about (a Spending Inbox row). Opaque pointer, never a
     * permission: the Edge accepts it only when uuid-shaped and every read stays
     * scoped to the caller's verified org, so a foreign id resolves to nothing.
     */
    transactionId?: string;
    /** Uploaded attachment refs; the Edge validates + mints signed URLs. */
    attachments?: Array<{ kind: string; mediaType: string; storagePath: string }>;
    /** Grant anchor for a drafting turn; the Edge forwards it to `ctx.extra.opportunityId`. */
    opportunityId?: string | null;
    /** Explicit sections to draft; the Edge sanitizes and bounds them. */
    inlineSections?: Array<{ id: string; text: string; section?: string }>;
  }) => {
    const clientTimezone = resolveClientTimezone(params.clientTimezone);
    return api.invoke(
      PHIL_SUPABASE_FUNCTION,
      attachActiveByok(params.nonprofitId, {
        action: 'chat',
        nonprofitId: params.nonprofitId,
        prompt: params.prompt,
        history: params.history,
        conversationId: params.conversationId ?? null,
        // Only forward campaignId when set, so non-campaign turns are unchanged.
        ...(params.campaignId ? { campaignId: params.campaignId } : {}),
        // Only forward the grant anchor when set (grant_draft reads it as ctx.extra).
        ...(params.opportunityId ? { opportunityId: params.opportunityId } : {}),
        // Only forward explicit sections when present; the edge bounds + sanitizes them.
        ...(params.inlineSections && params.inlineSections.length > 0
          ? { inlineSections: params.inlineSections }
          : {}),
        // Only forward locale when set, so a locale-less turn is unchanged.
        ...(params.locale ? { locale: params.locale } : {}),
        ...(clientTimezone ? { clientTimezone } : {}),
        // Only forward responseLength when set; the edge drops unknown values.
        ...(params.responseLength ? { responseLength: params.responseLength } : {}),
        ...(params.tone ? { tone: params.tone } : {}),
        ...(params.proactivity ? { proactivity: params.proactivity } : {}),
        // Only forward pageContext when set; the edge sanitizes unknown keys.
        ...(params.pageContext ? { pageContext: params.pageContext } : {}),
        // Only forward pageEntityId when set; a pointer the edge re-sanitizes.
        ...(params.pageEntityId ? { pageEntityId: params.pageEntityId } : {}),
        // Only forward programId when a program workspace is open.
        ...(params.programId ? { programId: params.programId } : {}),
        // Only forward transactionId when a money row is bound to the turn.
        ...(params.transactionId ? { transactionId: params.transactionId } : {}),
        // Only forward attachments when present; the edge validates + signs each.
        ...(params.attachments && params.attachments.length > 0
          ? { attachments: params.attachments }
          : {}),
        clientDebugId: params.clientDebugId ?? null,
        providerHint: params.providerHint ?? 'anthropic',
        stream: params.stream ?? false,
      }),
    );
  };

  return {
    /**
     * Phil - thin-agent runtime (`supabase/functions/phil`).
     * The `phil` function is action-routed (createDomainRouter); the chat turn is
     * the `chat` action. Does in-function auth, reuses the tactical params already
     * collected by the composer mapped to the Edge body. Returns a `PhilEnvelope`
     * (sync) when `stream` is falsy.
     */
    philChat,
    /** @deprecated Temporary bridge alias for Slice 2/3 callers; use `philChat`. */
    philV3Chat: philChat,

    /**
     * Phil one-shot text turn for plain feature surfaces (donor brief, grant
     * editor, campaign drafting, the workflow CTA). Calls the `phil`
     * function (sync, no stream) and returns a typed {@link PhilEnvelope} via
     * the structural guard, so callers read `envelope.message.text` /
     * `envelope.artifacts.cards` without re-coercing the body. Non-`completed`
     * statuses still return an envelope; transport errors return
     * `{ envelope: null, error }`. See `philTextTurn.ts`.
     */
    philTextTurn: (params: PhilTextTurnParams) =>
      requestPhilTextTurn(
        (chatParams) =>
          api.invoke(PHIL_SUPABASE_FUNCTION, {
            action: 'chat',
            nonprofitId: chatParams.nonprofitId,
            prompt: chatParams.prompt,
            history: chatParams.history,
            conversationId: chatParams.conversationId ?? null,
            // Only forward campaignId when set, so non-campaign turns are unchanged.
            ...(chatParams.campaignId ? { campaignId: chatParams.campaignId } : {}),
            // Only forward the grant / foundation anchor when set (loi_draft / grant_draft).
            ...(chatParams.opportunityId ? { opportunityId: chatParams.opportunityId } : {}),
            ...(chatParams.foundationId ? { foundationId: chatParams.foundationId } : {}),
            ...(chatParams.organizationName
              ? { organizationName: chatParams.organizationName }
              : {}),
            clientDebugId: chatParams.clientDebugId ?? null,
            providerHint: chatParams.providerHint ?? 'anthropic',
            stream: chatParams.stream ?? false,
          }),
        params,
      ),

    /** @deprecated Temporary bridge alias for follow-up cell callers; use `philTextTurn`. */
    philV3TextTurn: (params: PhilTextTurnParams) =>
      requestPhilTextTurn(
        (chatParams) =>
          api.invoke(PHIL_SUPABASE_FUNCTION, {
            action: 'chat',
            nonprofitId: chatParams.nonprofitId,
            prompt: chatParams.prompt,
            history: chatParams.history,
            conversationId: chatParams.conversationId ?? null,
            ...(chatParams.campaignId ? { campaignId: chatParams.campaignId } : {}),
            ...(chatParams.opportunityId ? { opportunityId: chatParams.opportunityId } : {}),
            ...(chatParams.foundationId ? { foundationId: chatParams.foundationId } : {}),
            ...(chatParams.organizationName
              ? { organizationName: chatParams.organizationName }
              : {}),
            clientDebugId: chatParams.clientDebugId ?? null,
            providerHint: chatParams.providerHint ?? 'anthropic',
            stream: chatParams.stream ?? false,
          }),
        params,
      ),

    philStagedRuntimeParseIntent: (params: Record<string, unknown>) =>
      api.invoke('nonprofit-api', { ...params, action: 'parse-intent' }),

    /**
     * Governed website crawl -> programs/campaigns preview or review-staged drafts.
     */
    philStagedWebsiteImport: (params: Record<string, unknown>) => {
      const { action: subAction, ...rest } = params;
      const importAction =
        typeof rest.importAction === 'string'
          ? rest.importAction
          : typeof subAction === 'string' && subAction !== 'website-import'
            ? subAction
            : undefined;
      return api.invoke('nonprofit-api', {
        ...rest,
        ...(importAction ? { importAction } : {}),
        action: 'website-import',
      });
    },

    /**
     * Grants Wave E3: commit one grant-approval sign-off through phil-v3 (the
     * flag-gated ON path). The Edge action validates the payload + org membership,
     * inserts one `grant_approval_events` row as service role with the JWT actor,
     * and writes one audit row. Flag-OFF grants keep the direct E1 `recordEvent`
     * path; this transport is only reached when `VITE_GRANTS_APPROVAL_PHIL` is on.
     */
    commitGrantApproval: (payload: CommitGrantApprovalPayload) => commitGrantApproval(payload),

    /**
     * Run a data census across all domains to understand what is populated.
     */
    getDataCensus: (nonprofitId: string) => getDataCensus(nonprofitId),

    /**
     * Load the cross-agent "nonprofit brain" for shared intelligence.
     */
    loadNonprofitBrain: async (nonprofitId: string) => {
      const [memoryRes, orgRes] = await Promise.all([
        get().listMemoryEntries(nonprofitId),
        get().loadOperationalOrg(nonprofitId),
      ]);

      if (memoryRes.error || orgRes.error) {
        return {
          data: null,
          error: memoryRes.error || orgRes.error,
        };
      }

      const memoryEntries = memoryRes.data || [];
      return {
        data: {
          memoryEntries,
          org: orgRes.data,
          summary: {
            totalEntries: memoryEntries.length,
            byType: memoryEntries.reduce(
              (acc: Record<string, number>, entry: { memory_type?: string }) => {
                const key = typeof entry.memory_type === 'string' ? entry.memory_type : 'unknown';
                acc[key] = (acc[key] || 0) + 1;
                return acc;
              },
              {},
            ),
          },
        },
        error: null,
      };
    },

    /**
     * Load the normalized operational org graph.
     */
    loadOperationalOrg: async (nonprofitId: string) => {
      const [positionsRes, assignmentsRes, reportingRes, routesRes] = await Promise.all([
        api.supabase
          .from('org_positions')
          .select(
            'id, nonprofit_id, canvas_node_id, title, function_key, seniority_level, seat_status, decision_scope, capability_keys, backup_position_id, approver_position_id, visual_metadata, source, created_at, updated_at',
          )
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: true }),
        api.supabase
          .from('org_position_assignments')
          .select(
            'id, nonprofit_id, position_id, team_member_id, profile_id, is_primary, status, assigned_by, assigned_at, ended_at, metadata',
          )
          .eq('nonprofit_id', nonprofitId)
          .is('ended_at', null),
        api.supabase
          .from('org_reporting_lines')
          .select(
            'id, nonprofit_id, parent_position_id, child_position_id, line_type, metadata, created_at',
          )
          .eq('nonprofit_id', nonprofitId),
        api.supabase
          .from('org_capability_routes')
          .select(
            'id, nonprofit_id, capability_key, owner_position_id, approver_position_id, escalation_position_id, backup_position_id, status, metadata, created_at, updated_at',
          )
          .eq('nonprofit_id', nonprofitId)
          .order('capability_key', { ascending: true }),
      ]);

      const error =
        positionsRes.error || assignmentsRes.error || reportingRes.error || routesRes.error || null;

      return {
        data: {
          positions: positionsRes.data || [],
          assignments: assignmentsRes.data || [],
          reportingLines: reportingRes.data || [],
          capabilityRoutes: routesRes.data || [],
        },
        error,
      };
    },

    /**
     * Persist the operational org graph while keeping nonprofits.org_chart as the canvas state.
     */
    syncOperationalOrg: async ({
      nonprofitId,
      nodes,
      connections,
      team,
    }: Parameters<typeof buildOperationalOrgSnapshot>[0]) => {
      const snapshot = buildOperationalOrgSnapshot({ nonprofitId, nodes, connections, team });
      const supabase = api.supabase;

      const existing = await get().loadOperationalOrg(nonprofitId);
      if (existing.error) {
        return { data: null, error: existing.error };
      }

      const existingPositionIds = new Set(
        (existing.data?.positions || []).map((item: { id: string }) => item.id),
      );
      const nextPositionIds = new Set(snapshot.positions.map((item) => item.id));
      const stalePositionIds = [...existingPositionIds].filter(
        (id: string) => !nextPositionIds.has(id),
      );

      if (snapshot.positions.length > 0) {
        const { error } = await supabase
          .from('org_positions')
          .upsert(snapshot.positions, { onConflict: 'id' });
        if (error) return { data: null, error };
      }

      const existingRouteIds = new Set(
        (existing.data?.capabilityRoutes || []).map(
          (item: { capability_key: string }) => item.capability_key,
        ),
      );
      const nextRouteKeys = new Set(snapshot.capabilityRoutes.map((item) => item.capability_key));
      const staleRouteKeys = [...existingRouteIds].filter((id: string) => !nextRouteKeys.has(id));

      if (snapshot.capabilityRoutes.length > 0) {
        const { error } = await supabase
          .from('org_capability_routes')
          .upsert(snapshot.capabilityRoutes, { onConflict: 'nonprofit_id,capability_key' });
        if (error) return { data: null, error };
      }

      const { error: deleteAssignmentsError } = await supabase
        .from('org_position_assignments')
        .delete()
        .eq('nonprofit_id', nonprofitId);
      if (deleteAssignmentsError) return { data: null, error: deleteAssignmentsError };

      if (snapshot.assignments.length > 0) {
        const { error } = await supabase
          .from('org_position_assignments')
          .insert(snapshot.assignments);
        if (error) return { data: null, error };
      }

      const { error: deleteReportingError } = await supabase
        .from('org_reporting_lines')
        .delete()
        .eq('nonprofit_id', nonprofitId);
      if (deleteReportingError) return { data: null, error: deleteReportingError };

      if (snapshot.reportingLines.length > 0) {
        const { error } = await supabase
          .from('org_reporting_lines')
          .insert(snapshot.reportingLines);
        if (error) return { data: null, error };
      }

      if (staleRouteKeys.length > 0) {
        const { error } = await supabase
          .from('org_capability_routes')
          .delete()
          .eq('nonprofit_id', nonprofitId)
          .in('capability_key', staleRouteKeys);
        if (error) return { data: null, error };
      }

      if (stalePositionIds.length > 0) {
        const { error } = await supabase.from('org_positions').delete().in('id', stalePositionIds);
        if (error) return { data: null, error };
      }

      return { data: snapshot, error: null };
    },

    getOrgInsights: async (nonprofitId: string) => {
      const runtime = await get().loadOperationalOrg(nonprofitId);
      if (runtime.error) return { data: null, error: runtime.error };

      return {
        data: buildOrgInsights({
          positions: runtime.data.positions,
          assignments: runtime.data.assignments,
          capabilityRoutes: runtime.data.capabilityRoutes,
          reportingLines: runtime.data.reportingLines,
        }),
        error: null,
      };
    },

    resolveCapabilityRoute: async (nonprofitId: string, capabilityKey: string) => {
      const runtime = await get().loadOperationalOrg(nonprofitId);
      if (runtime.error) return { data: null, error: runtime.error };

      return {
        data: resolveCapabilityRoute({
          capabilityKey,
          positions: runtime.data.positions,
          assignments: runtime.data.assignments,
          capabilityRoutes: runtime.data.capabilityRoutes,
        }),
        error: null,
      };
    },

    /**
     * Semantic search across the platform.
     */
    semanticSearch: (params: Record<string, unknown>) => api.invoke('semantic-search', params),

    /**
     * Crisis-aware discovery: resolve a live world event from a question that may never
     * have named it, then find the organizations responding to it.
     *
     * Separate from `semanticSearch` on purpose. That route is one hop over org
     * embeddings and answers "who does this kind of work". This one resolves the WORLD
     * first, which costs a strong-tier model call, so it is gated behind its own shape
     * test and its own tighter rate limit rather than riding the search faucet.
     */
    crisisDiscovery: (params: { query: string }) => api.invoke('crisis-discovery', params),

    /**
     * Generate an embedding for text.
     */
    generateEmbedding: (_text: string) =>
      Promise.resolve({ data: null, error: new Error('Embedding service not yet deployed') }),

    /**
     * Collective Network Intelligence (CNI) discovery.
     * Combines semantic mission similarity with network-based resonance.
     */
    collectiveDiscovery: (params: Record<string, unknown>) =>
      api.rpc('scary_accurate_discovery', params),

    /**
     * Get a nonprofit's semantic vector for CNI seeding.
     *
     * Reads `embedding_v3`, the Voyage 1024-dim column, because that is the vector
     * `scary_accurate_discovery` compares against as of migration 20260812174424.
     * The old `mission_embedding` is a 768-dim Gemini column that has never held a
     * value on any row (verified live 2026-08-12: non-null on 0 of 69), so seeding
     * from it handed the RPC a NULL and CNI could never return anything.
     *
     * Still named for the mission because that is what the vector encodes:
     * scout_embed's build_embedding_text feeds ORGANIZATION + MISSION + DESCRIPTION
     * into `embedding_v3`, so the one Voyage vector carries what the two legacy
     * columns were separately reaching for.
     */
    getMissionEmbedding: (nonprofitId: string) =>
      api.get('nonprofits', nonprofitId, { select: 'embedding_v3' }),

    /**
     * Track a Phil AI interaction (fire-and-forget).
     */
    trackInteraction: (params: Record<string, unknown>) => api.insert('analytics_events', params),
  };
}
