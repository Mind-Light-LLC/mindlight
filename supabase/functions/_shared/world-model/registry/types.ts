/**
 * Capability registry type definitions.
 *
 * A Capability is a transport-agnostic declaration of something that can be
 * done within the nonprofit domain. It is the "A" (action space) of the world
 * model.
 *
 * Capabilities carry:
 *   - Identity (name, human description)
 *   - Classification (access, scope, domain)
 *   - Schema (input params, output shape)
 *   - Handler (the implementation)
 *   - Preconditions (what must exist in the snapshot)
 *   - Metadata for adapter generation (Gemini function declarations, MCP tools)
 */

import type { EgressBudget } from './egressBudget.ts';
import type { EntityClass } from '../domain/mod.ts';
import type { Provenance } from '../domain/types.ts';

/**
 * What a capability does to state:
 *   `read`  — queries data, no mutation
 *   `write` — mutates persistent state or starts a stateful process
 */
export type CapabilityAccess = 'read' | 'write';

/**
 * Three-band access-control concept, ordered: public < workspace < staff.
 *
 *   `public`    — anonymous, Discovery Map, external MCP consumers
 *   `workspace` — authenticated org members (Phil v2, workspace UI)
 *   `staff`     — Mind Light internal staff operations
 *
 * registry.filterByScope(max) returns capabilities at or below a band.
 * Phil v2's existing "private" scope maps to "workspace" here.
 */
export type CapabilityScope = 'public' | 'workspace' | 'staff';

/** Ordered scope bands for comparison. */
export const SCOPE_ORDER: Record<CapabilityScope, number> = {
  public: 0,
  workspace: 1,
  staff: 2,
};

/**
 * Functional domain the capability belongs to — aligns with workspace pillars.
 */
export type CapabilityDomain =
  | 'grants'
  | 'programs'
  | 'finance'
  | 'donors'
  | 'campaigns'
  | 'events'
  | 'team'
  | 'strategy'
  | 'discovery'
  | 'general';

/**
 * JSON-Schema-compatible parameter definition.
 * Matches Gemini's function declaration schema and PhilV2Tool parameter shape.
 */
export type ParameterDef = {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array';
  description?: string;
  minimum?: number;
  maximum?: number;
  /**
   * Element schema for an `array` parameter. `enum` is allowed here, not only at
   * the top level, so an array-of-enum parameter can state its closed set to the
   * model. Additive and optional: every existing `items` literal still checks.
   */
  items?: { type: string; enum?: string[] };
  enum?: string[];
};

/**
 * Input schema for a capability — JSON-Schema "object" shape.
 */
export type CapabilityInputSchema = {
  type: 'object';
  properties: Record<string, ParameterDef>;
  required?: string[];
};

/**
 * Output schema for a capability — describes the shape of successful results.
 * Required for the MCP adapter (Phase 2). Informational, not enforced yet.
 */
export type CapabilityOutputSchema = {
  type: 'object';
  description: string;
  fields?: Record<string, { type: string | readonly string[]; description?: string }>;
};

/**
 * Preconditions that must hold for a capability to be executable.
 */
export type CapabilityPreconditions = {
  requiredEntities?: EntityClass[];
  minimumPlan?: string | null;
  requiresAuth: boolean;
};

/**
 * The execution context passed to capability handlers.
 * Built by the consuming Edge function (not by the library itself).
 *
 * SECURITY INVARIANT: The caller must verify the actor's membership of
 * ctx.nonprofitId before calling invoke(). The service-role client bypasses
 * RLS — tenant isolation is enforced in application code.
 */
export type CapabilityContext = {
  /** Service-role Supabase client (bypasses RLS). */
  db: SupabaseClient;
  /** The nonprofit this invocation operates on. Null for public capabilities. */
  nonprofitId: string | null;
  /** The authenticated user ID (null for anonymous/public). */
  userId: string | null;
  /** The maximum scope band the caller is allowed to access. */
  callerScope: CapabilityScope;
  /**
   * The turn's shared data-egress budget, created once per turn by the read
   * context adapter. Optional so that callers which invoke a single capability
   * outside a loop (and therefore cannot accumulate) need not construct one;
   * when absent, `invoke` enforces no cumulative ceiling.
   */
  egress?: EgressBudget;
  /**
   * Who is acting, for the audit row. Absent means Phil, which is what every
   * caller was before the MCP server existed. An outside agent sets it so its
   * reads are recorded as its own and never as Phil's.
   */
  actor?: { id: string; type: 'agent' | 'user' | 'system' };
  /**
   * The acting person's record access (packages/access), applied by `invoke`
   * before any handler runs. Returns the refusal sentence when this person may
   * not read this capability's records, else null. Absent means no person-level
   * narrowing (MCP, staff tools), exactly as before.
   */
  recordGuard?: (cap: { name: string; domain?: string }) => string | null;
};

/**
 * Minimal Supabase client interface — just enough for handlers.
 * Avoids importing the full supabase-js types (which are Node-specific).
 */
export type SupabaseClient = {
  from: (table: string) => SupabaseQueryBuilder;
};

export type SupabaseQueryBuilder = {
  select: (columns: string) => SupabaseFilterBuilder;
  insert: (data: Record<string, unknown> | Record<string, unknown>[]) => SupabaseFilterBuilder;
  update: (data: Record<string, unknown>) => SupabaseFilterBuilder;
};

export type SupabaseFilterBuilder = {
  eq: (column: string, value: unknown) => SupabaseFilterBuilder;
  neq: (column: string, value: unknown) => SupabaseFilterBuilder;
  in: (column: string, values: unknown[]) => SupabaseFilterBuilder;
  gte: (column: string, value: unknown) => SupabaseFilterBuilder;
  lte: (column: string, value: unknown) => SupabaseFilterBuilder;
  ilike: (column: string, pattern: string) => SupabaseFilterBuilder;
  /** jsonb/array containment (`@>`), e.g. `.contains('trace', { dedupeKey })`. */
  contains: (column: string, value: Record<string, unknown>) => SupabaseFilterBuilder;
  order: (
    column: string,
    opts?: { ascending?: boolean; nullsFirst?: boolean },
  ) => SupabaseFilterBuilder;
  limit: (count: number) => SupabaseFilterBuilder;
  /** Re-select after a mutation, e.g. `.insert(row).select('id').single()`. */
  select: (columns: string) => SupabaseFilterBuilder;
  single: () => Promise<{ data: unknown; error: { message: string } | null }>;
  then: (
    resolve: (value: { data: unknown[]; error: { message: string } | null }) => void,
  ) => Promise<void>;
};

/**
 * Capability result — discriminated union.
 *
 * Success branch optionally carries `provenance` so every piece of data Phil
 * surfaces can be traced back to its canonical DB table and freshness timestamp
 * (NWM rule: "Anything Phil asserts must trace to a row.").
 */
export type CapabilityResult =
  | { ok: true; data: Record<string, unknown>; provenance?: Provenance }
  | { ok: false; error: string };

/**
 * Handler function signature.
 */
export type CapabilityHandler = (
  args: Record<string, unknown>,
  ctx: CapabilityContext,
) => Promise<CapabilityResult>;

/**
 * The core Capability type — a single action in the nonprofit action space.
 */
export type Capability = {
  /** Unique identifier — snake_case. */
  name: string;

  /** Human-readable description (three-part Phil v2 pattern). */
  description: string;

  /** What this capability does to state. */
  access: CapabilityAccess;

  /** Three-band scope: public < workspace < staff. */
  scope: CapabilityScope;

  /** Which workspace pillar/domain it belongs to. */
  domain: CapabilityDomain;

  /** Input parameter schema. */
  input: CapabilityInputSchema;

  /** Output schema (required for MCP adapter). */
  output: CapabilityOutputSchema;

  /** Preconditions for execution. */
  preconditions: CapabilityPreconditions;

  /** The handler implementation. */
  handler: CapabilityHandler;

  /** Tags for filtering/grouping. */
  tags?: string[];
};

/**
 * A filter for querying the capability catalog.
 */
export type CapabilityFilter = {
  access?: CapabilityAccess;
  scope?: CapabilityScope;
  domain?: CapabilityDomain;
  requiresAuth?: boolean;
  tags?: string[];
};
