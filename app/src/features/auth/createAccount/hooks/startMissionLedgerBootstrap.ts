import { bootstrapMissionLedger } from '@api';

/**
 * Kick off the Mission Ledger bootstrap for a freshly provisioned org.
 *
 * WHY THIS IS FIRE-AND-FORGET. The bootstrapper crawls up to 10 pages of the
 * org's own website at a 12s per-page timeout, so a cold run against a slow
 * site can take a minute or more. The user must land in their workspace
 * immediately; nothing about the starter Ledger is worth holding the signup
 * chain open for. So this returns void, is never awaited, and never throws.
 *
 * WHY IT IS SAFE TO LOSE. If the tab closes mid-run, or the call fails, the
 * review route (`/mission-ledger/:nonprofitId/review`) re-reads the live tables
 * and composes the starter itself when it finds them empty. This call is the
 * fast path, not the only path.
 *
 * The write path is upsert-shaped on mission and voice profile, so a duplicate
 * run overwrites rather than double-inserting. Pillars and aspirations DO
 * insert per run, which is why the in-flight guard below exists: it stops the
 * common double-fire (a re-render, a retried provisioning attempt) from
 * producing two sets of pillars for one org.
 */

/** Orgs this tab has already started a bootstrap for. */
const started = new Set<string>();

export interface StartMissionLedgerBootstrapInput {
  nonprofitId: string | null | undefined;
  /**
   * JWT from the OTP session. Passed explicitly because this runs in the
   * post-signup window where `auth.getSession()` may not have settled yet.
   */
  accessToken: string | null;
  /** Website from the signup form, used when the org row has none yet. */
  websiteUrl?: string | null;
  ein?: string | null;
}

export function startMissionLedgerBootstrap(input: StartMissionLedgerBootstrapInput): void {
  const nonprofitId = (input.nonprofitId || '').trim();
  if (!nonprofitId) return;
  if (started.has(nonprofitId)) return;
  started.add(nonprofitId);

  const websiteUrl = (input.websiteUrl || '').trim();
  const ein = (input.ein || '').trim();

  void bootstrapMissionLedger(nonprofitId, {
    accessToken: input.accessToken,
    ...(websiteUrl ? { websiteUrl } : {}),
    ...(ein ? { ein } : {}),
  })
    .then(({ data, error }) => {
      // `@api` resolves with `{ data, error }` and never rejects, so a failure
      // arrives here rather than in `.catch`. Checking `error` is the only way
      // to tell a real write from a silent no-op.
      if (error) {
        started.delete(nonprofitId);
        if (import.meta.env.DEV) {
          console.warn('[mission-ledger] bootstrap failed', {
            nonprofitId,
            message: error.message,
          });
        }
        return;
      }
      if (import.meta.env.DEV) {
        console.info('[mission-ledger] bootstrap complete', {
          nonprofitId,
          pillars: data?.pillarsCount ?? 0,
          seconds: data?.secondsElapsed ?? null,
        });
      }
    })
    .catch(() => {
      // Defensive: a transport-layer throw that bypassed the envelope.
      started.delete(nonprofitId);
    });
}

/** Test seam: forget which orgs this tab has already bootstrapped. */
export function resetMissionLedgerBootstrapGuard(): void {
  started.clear();
}
