/**
 * Deployed Supabase Edge function slugs for Phil.
 * `PHIL_SUPABASE_FUNCTION` is the single chat runtime. Every non-chat Phil action
 * (governance + runtime reads AND the platform actions: API keys, webhooks, context
 * bundle, memory-capture-from-turn) routes to `PHIL_OPS_SUPABASE_FUNCTION`. The legacy
 * `phil-api` function was retired in the 2026-06-17 cutover.
 */
/** Phil unified thin-agent runtime (`supabase/functions/phil`). Single chat runtime. */
export const PHIL_SUPABASE_FUNCTION = 'phil' as const;

/** @deprecated Temporary bridge alias for Slice 2 callers; use `PHIL_SUPABASE_FUNCTION`. */
export const PHIL_V3_SUPABASE_FUNCTION = PHIL_SUPABASE_FUNCTION;

/** Governance + runtime reads AND platform actions - hosted by phil-ops in Edge. */
export const PHIL_OPS_SUPABASE_FUNCTION = 'phil-ops' as const;

export const PHIL_OPS_ACTIONS = new Set<string>([
  // Governance + runtime reads (philGovernanceActions in Edge).
  'runtime',
  'memory-list',
  'memory-quota-status',
  'memory-promote',
  'memory-update',
  'memory-correct',
  'memory-forget',
  'memory-document-get',
  'memory-document-save',
  'memory-document-compile-from-entries',
  'governance-events-list',
  'work-item-list',
  'work-item-get',
  'work-item-create',
  'work-item-update',
  'work-item-edit-args',
  'work-item-approve',
  'work-item-reject',
  'work-item-execute',
  'work-item-run',
  'run-list',
  'insights',
  // Platform actions migrated off phil-api (2026-06-17 cutover).
  'getContextBundle',
  'createPhilApiKey',
  'listPhilApiKeys',
  'revokePhilApiKey',
  // Developer portal (REST API keys, usage and request log).
  'rotatePhilApiKey',
  'getApiAccess',
  'getApiUsage',
  'listApiRequests',
  'listWebhookSubscriptions',
  'createWebhookSubscription',
  'deleteWebhookSubscription',
  'memory-capture-from-turn',
  // Auto-title a new thread from its first user message (Claude Haiku).
  'generate-conversation-title',
]);
