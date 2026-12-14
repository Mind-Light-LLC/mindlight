/**
 * PhilContextBundleV1: versioned export for external tools, MCP, and in-app provenance.
 * One assembly + redaction path (see buildPhilContextBundleV1).
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';

export const PHIL_CONTEXT_BUNDLE_VERSION = '1.0.0' as const;

export type PhilContextLayerFlags = {
  workspace: boolean;
  session: boolean;
  modelContext: boolean;
  product: boolean;
};

export const defaultLayerFlags: PhilContextLayerFlags = {
  workspace: true,
  session: true,
  modelContext: true,
  product: true,
};

export type PhilContextBundleV1 = {
  schemaVersion: typeof PHIL_CONTEXT_BUNDLE_VERSION;
  generatedAt: string;
  redactionProfile: 'standard' | 'internal';
  nonprofitId: string;
  workspace?: {
    orgName: string | null;
    mission: string | null;
    planType: string | null;
    einLast4: string | null;
    runtimeVersion?: string | null;
    memoryEntryCounts?: Record<string, number> | null;
    recentMemories?: Array<{
      id: string;
      content: string;
      subject: string | null;
      updatedBy: string | null;
      channel: string | null;
      updatedAt: string | null;
    }>;
  };
  session?: {
    conversationId: string | null;
    modeKey: string | null;
    sessionTitle: string | null;
    messageTail: Array<{ role: string; preview: string }>;
    sourceContext: Record<string, unknown> | null;
    partnerDataSources: string[] | null;
  };
  modelContext?: {
    assistantRunId: string | null;
    dataSources: unknown[];
    workflowTrace: unknown[];
    toolTrace: unknown[];
    metadataExcerpt: Record<string, unknown> | null;
  };
  product?: {
    planType: string | null;
    effectiveTier: string | null;
    quotaRemaining: number | null;
    economyMode: boolean | null;
  };
};

const truncateStr = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);

/** Deep redact: shorten strings, strip obvious large blobs in model context. */
export function redactBundleForProfile(
  bundle: PhilContextBundleV1,
  profile: 'standard' | 'internal',
): PhilContextBundleV1 {
  if (profile === 'internal') {
    return bundle;
  }
  const clone = JSON.parse(JSON.stringify(bundle)) as PhilContextBundleV1;
  if (clone.session?.sourceContext) {
    const sc = { ...clone.session.sourceContext } as Record<string, unknown>;
    for (const k of Object.keys(sc)) {
      const v = sc[k];
      if (typeof v === 'string' && v.length > 2000) {
        sc[k] = truncateStr(v, 2000);
      }
    }
    clone.session.sourceContext = sc;
  }
  if (clone.modelContext?.toolTrace && Array.isArray(clone.modelContext.toolTrace)) {
    clone.modelContext.toolTrace = clone.modelContext.toolTrace.map((e: unknown) => {
      if (e && typeof e === 'object') {
        const o = { ...(e as Record<string, unknown>) };
        for (const key of Object.keys(o)) {
          if (typeof o[key] === 'string' && (o[key] as string).length > 2000) {
            o[key] = truncateStr(o[key] as string, 2000);
          }
        }
        return o;
      }
      return e;
    });
  }
  if (clone.modelContext?.dataSources && Array.isArray(clone.modelContext.dataSources)) {
    clone.modelContext.dataSources = clone.modelContext.dataSources.map((d: unknown) => {
      if (d && typeof d === 'object') {
        const o = { ...(d as Record<string, unknown>) };
        for (const key of Object.keys(o)) {
          if (typeof o[key] === 'string' && (o[key] as string).length > 1500) {
            o[key] = truncateStr(o[key] as string, 1500);
          }
        }
        return o;
      }
      return d;
    });
  }
  return clone;
}

function lastFourEin(ein: string | null | undefined): string | null {
  if (!ein || typeof ein !== 'string') return null;
  const d = ein.replace(/\D/g, '');
  if (d.length < 4) return '****';
  return d.slice(-4);
}

function tailMessages(messages: unknown, limit = 6): Array<{ role: string; preview: string }> {
  if (!Array.isArray(messages)) return [];
  const slice = messages.slice(-limit) as Array<{ role?: string; content?: string }>;
  return slice
    .filter((m) => m && typeof m.content === 'string')
    .map((m) => ({
      role: m.role || 'user',
      preview: truncateStr(String(m.content || ''), 400),
    }));
}

export type BuildBundleOptions = {
  nonprofitId: string;
  /** Service-role client (caller must have already authorized). */
  supabase: SupabaseClient;
  conversationId?: string | null;
  assistantRunId?: string | null;
  layers?: Partial<PhilContextLayerFlags>;
  redactionProfile?: 'standard' | 'internal';
  /** Optional: partner flags from last client request (not in DB). */
  partnerDataSourcesFromClient?: string[] | null;
  sourceContextFromClient?: Record<string, unknown> | null;
};

export async function buildPhilContextBundleV1(
  opts: BuildBundleOptions,
): Promise<PhilContextBundleV1> {
  const layers: PhilContextLayerFlags = { ...defaultLayerFlags, ...opts.layers };
  const redactionProfile = opts.redactionProfile ?? 'standard';
  const { nonprofitId, supabase } = opts;

  const { data: nonprofit, error: npError } = await supabase
    .from('nonprofits')
    .select('id, name, mission:mission_statement, plan_type, ein')
    .eq('id', nonprofitId)
    .maybeSingle();
  if (npError) throw npError;
  if (!nonprofit) throw new Error('Nonprofit not found');

  const bundle: PhilContextBundleV1 = {
    schemaVersion: PHIL_CONTEXT_BUNDLE_VERSION,
    generatedAt: new Date().toISOString(),
    redactionProfile,
    nonprofitId,
  };

  if (layers.workspace) {
    let recentMemories: NonNullable<PhilContextBundleV1['workspace']>['recentMemories'] = undefined;
    try {
      const { data: memRows } = await supabase
        .from('phil_memory_entries')
        .select('id, content, structured_payload, updated_at, observed_at')
        .eq('nonprofit_id', nonprofitId)
        .eq('scope', 'nonprofit')
        .eq('visibility', 'team')
        .eq('memory_type', 'semantic')
        .in('status', ['active', 'approved'])
        .is('valid_to', null)
        .order('updated_at', { ascending: false })
        .limit(10);
      if (Array.isArray(memRows) && memRows.length > 0) {
        recentMemories = memRows.map((raw) => {
          const r = raw as Record<string, unknown>;
          const p =
            r.structured_payload && typeof r.structured_payload === 'object'
              ? (r.structured_payload as Record<string, unknown>)
              : {};
          return {
            id: String(r.id ?? ''),
            content: truncateStr(String(r.content ?? ''), 400),
            subject: typeof p.subject === 'string' ? p.subject : null,
            updatedBy:
              typeof p.updated_by_name === 'string'
                ? p.updated_by_name
                : typeof p.updated_by === 'string'
                  ? p.updated_by
                  : null,
            channel: typeof p.channel === 'string' ? p.channel : null,
            updatedAt:
              typeof r.updated_at === 'string'
                ? r.updated_at
                : typeof r.observed_at === 'string'
                  ? r.observed_at
                  : null,
          };
        });
      }
    } catch {
      // Fail-soft: external bundle still succeeds when memory rows are unavailable.
    }
    bundle.workspace = {
      orgName: nonprofit.name ?? null,
      mission: nonprofit.mission ? truncateStr(nonprofit.mission, 4000) : null,
      planType: nonprofit.plan_type ?? null,
      einLast4: lastFourEin(nonprofit.ein as string | undefined),
      ...(recentMemories ? { recentMemories } : {}),
    };
  }

  let conversation: {
    id: string;
    mode_key?: string | null;
    session_title?: string | null;
    messages?: unknown;
  } | null = null;

  const convoId = opts.conversationId ?? null;
  if (convoId) {
    const { data: conv, error: cErr } = await supabase
      .from('phil_conversations')
      .select('id, mode_key, session_title, messages')
      .eq('id', convoId)
      .eq('nonprofit_id', nonprofitId)
      .maybeSingle();
    if (cErr) throw cErr;
    conversation = conv;
  }

  if (layers.session) {
    bundle.session = {
      conversationId: conversation?.id ?? convoId,
      modeKey: conversation?.mode_key ?? null,
      sessionTitle: conversation?.session_title ?? null,
      messageTail: tailMessages(conversation?.messages, 8),
      sourceContext: opts.sourceContextFromClient ?? null,
      partnerDataSources: opts.partnerDataSourcesFromClient ?? null,
    };
  }

  let run: Record<string, unknown> | null = null;
  if (opts.assistantRunId) {
    const { data: r, error: rErr } = await supabase
      .from('phil_assistant_runs')
      .select('id, data_sources, workflow_trace, metadata, capability_key, run_status, created_at')
      .eq('id', opts.assistantRunId)
      .eq('nonprofit_id', nonprofitId)
      .maybeSingle();
    if (rErr) throw rErr;
    run = r as Record<string, unknown> | null;
  } else if (convoId && layers.modelContext) {
    const { data: r, error: r2 } = await supabase
      .from('phil_assistant_runs')
      .select('id, data_sources, workflow_trace, metadata, capability_key, run_status, created_at')
      .eq('nonprofit_id', nonprofitId)
      .eq('conversation_id', convoId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (r2) throw r2;
    run = r as Record<string, unknown> | null;
  }

  if (layers.modelContext && run) {
    const meta = run.metadata as Record<string, unknown> | null;
    const toolTrace = (meta?.toolTrace as unknown[]) || [];
    const researchTrace = (meta?.researchTrace as unknown[]) || [];
    bundle.modelContext = {
      assistantRunId: run.id as string,
      dataSources: Array.isArray(run.data_sources) ? run.data_sources : [],
      workflowTrace: Array.isArray(run.workflow_trace) ? run.workflow_trace : [],
      toolTrace: [...toolTrace, ...researchTrace].slice(0, 50),
      metadataExcerpt: meta
        ? {
            jobLabel: meta.jobLabel ?? null,
            actionName: meta.actionName ?? null,
            quotaRemaining: meta.quotaRemaining ?? null,
            researchPolicy: meta.researchPolicy ?? null,
          }
        : null,
    };
  } else if (layers.modelContext) {
    bundle.modelContext = {
      assistantRunId: null,
      dataSources: [],
      workflowTrace: [],
      toolTrace: [],
      metadataExcerpt: null,
    };
  }

  if (layers.product) {
    bundle.product = {
      planType: nonprofit.plan_type ?? null,
      effectiveTier: nonprofit.plan_type ?? null,
      quotaRemaining: null,
      economyMode: null,
    };
  }

  if (redactionProfile === 'standard') {
    return redactBundleForProfile(bundle, 'standard');
  }
  return bundle;
}
