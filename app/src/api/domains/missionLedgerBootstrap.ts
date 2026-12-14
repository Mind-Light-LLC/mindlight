import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MISSION LEDGER BOOTSTRAP — the caller for `mission-ledger-bootstrapper`
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * The bootstrapper edge function composes a starter Ledger (mission, pillars,
 * aspirations, voice profile) from public data: the IRS BMF row for the org's
 * EIN, the Candid partner cache, and a bounded crawl of the org's own website.
 * See `supabase/functions/mission-ledger-bootstrapper/` and
 * `docs/engineering/MISSION_LEDGER.md` section 4.
 *
 * Why this module exists: the function shipped in Sprint 1.2 with no caller at
 * all, so 629 of 630 production orgs had an empty Ledger and every
 * mission-grounded or voice-grounded Phil answer silently fell back to a
 * generic register. This is the client half that was never written.
 *
 * Auth: `verify_jwt = true` on the function, and it calls
 * `assertNonprofitMembership` per action, so the caller must be a member of
 * the target org. Right after signup `auth.getSession()` may not have settled,
 * which is why `accessToken` is passed explicitly from the provisioning flow.
 *
 * Kept out of `missionLedger.ts` deliberately: that module is the table-level
 * CRUD surface and is already near the modularity ceiling. This one is the
 * single edge-function call.
 */

/** Per-source outcome the function reports back for the review surface. */
export type MissionLedgerSourceSummary = Record<string, unknown>;

/** Shape returned by the `bootstrap` action (`BootstrapResult` edge-side). */
export interface MissionLedgerBootstrapResult {
  ok: boolean;
  /** `audit_logs.id` of the `pending_review` row, keyed by the review flow. */
  draftRevisionId: string;
  sourceSummary: MissionLedgerSourceSummary;
  pillarsCount: number;
  secondsElapsed: number;
}

export interface BootstrapMissionLedgerOptions {
  /**
   * Explicit JWT. Required when calling in the post-signup window before the
   * Supabase client's in-memory session has propagated.
   */
  accessToken?: string | null;
  /** Overrides `nonprofits.website_url` for the crawl source. */
  websiteUrl?: string;
  /** Overrides `nonprofits.ein` for the IRS BMF lookup. */
  ein?: string;
  /**
   * Caller-side ceiling. The bootstrapper crawls up to 10 pages at a 12s
   * per-page timeout, so a cold run against a slow site is genuinely slow.
   * Past this the promise settles to `{ data: null, error }` while the request
   * keeps running server-side. Safe because the write path is upsert-shaped on
   * mission and voice profile, and because the review route re-reads the live
   * tables rather than trusting this return value.
   */
  timeoutMs?: number;
}

/**
 * Compose and WRITE a starter Ledger for one org.
 *
 * Returns the `{ data, error }` envelope the rest of `@api` uses. It never
 * throws, so callers must check `error` — a rejected promise is not how a
 * failure surfaces here.
 */
export async function bootstrapMissionLedger(
  nonprofitId: string,
  options: BootstrapMissionLedgerOptions = {},
): Promise<{ data: MissionLedgerBootstrapResult | null; error: Error | null }> {
  const id = (nonprofitId || '').trim();
  if (!id) {
    return { data: null, error: new Error('nonprofitId is required') };
  }

  const { data, error } = await api.invoke(
    'mission-ledger-bootstrapper',
    {
      action: 'bootstrap',
      nonprofitId: id,
      ...(options.websiteUrl ? { websiteUrl: options.websiteUrl } : {}),
      ...(options.ein ? { ein: options.ein } : {}),
    },
    {
      accessToken: options.accessToken ?? null,
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
    },
  );

  if (error) return { data: null, error };
  return { data: (data as MissionLedgerBootstrapResult) ?? null, error: null };
}

/**
 * Compose a starter Ledger WITHOUT writing it. Same sources, same extractors,
 * no database mutation. Useful as a "what would we say about us?" preview.
 */
export async function previewMissionLedger(
  nonprofitId: string,
  options: BootstrapMissionLedgerOptions = {},
): Promise<{ data: unknown; error: Error | null }> {
  const id = (nonprofitId || '').trim();
  if (!id) {
    return { data: null, error: new Error('nonprofitId is required') };
  }

  return api.invoke(
    'mission-ledger-bootstrapper',
    {
      action: 'preview',
      nonprofitId: id,
      ...(options.websiteUrl ? { websiteUrl: options.websiteUrl } : {}),
      ...(options.ein ? { ein: options.ein } : {}),
    },
    {
      accessToken: options.accessToken ?? null,
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
    },
  );
}

export const missionLedgerBootstrap = {
  bootstrapMissionLedger,
  previewMissionLedger,
} as const;
