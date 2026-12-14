/**
 * Client metadata for one Phil tool declared after cell F3.
 *
 * The client cannot import the Edge declarations (`supabase/functions/_shared/
 * lam/tools/<area>.ts`), so each area keeps the client half of its tools in
 * `metadata/<area>.ts`, and `metadata/mod.ts` spreads them into the shared
 * maps. The Deno tool-list parity test checks every Edge tool has an
 * entry here and every entry here has an Edge tool. It reads these files as
 * text, so keep each area file one object literal of
 * `name: { runs, risk?, capabilityKey?, access? }` entries. No `any`.
 */

/** `client`: an `ACTION_HANDLERS` handler runs it after approval. `edge`: the Edge does. */
export type ClientToolRuns = 'client' | 'edge';

/** The access check `checkActionCapability` makes before a client handler runs. */
export interface ClientToolAccess {
  /** A `feature:*` key checked by `public.user_has_capability`. */
  readonly featureCapability: string;
  /** Seniority floor on `public.nonprofit_team_role_tier` (0 most senior, 4 staff). */
  readonly maxRoleTier: number;
}

export interface ClientToolMeta {
  readonly runs: ClientToolRuns;
  /** Default `commits_on_approve`. Must match the Edge declaration's `risk`. */
  readonly risk?: 'draft' | 'commits_on_approve';
  /** Approval routing key (client tools). Missing on a client tool denies it. */
  readonly capabilityKey?: string;
  /** Access requirement (client tools). Missing on a client tool denies it. */
  readonly access?: ClientToolAccess;
}

export type ClientToolMetaMap = Readonly<Record<string, ClientToolMeta>>;
