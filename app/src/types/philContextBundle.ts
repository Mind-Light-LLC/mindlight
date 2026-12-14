/**
 * PhilContextBundleV1 — mirror of Edge `philContextBundle` contract for the web app.
 * Keep in sync with supabase/functions/_shared/philContextBundle.ts
 */
export const PHIL_CONTEXT_BUNDLE_VERSION = '1.0.0' as const;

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
