/**
 * The one shape of wait the signup chain is allowed to have: bounded.
 *
 * Measured on 2026-08-24: every spinner on the create-account critical path
 * sat on an await with no ceiling. `api.invoke` carries no timeout, the OTP
 * send and verify calls carry none, and the attribution upsert carries none,
 * so a single stalled request left "Send my code", "Verify and continue" or
 * the whole chain (attribution gates the concierge mount) spinning with no
 * exit. A ceiling turns that into an error the user can act on.
 *
 * The losing promise is NOT cancelled: the underlying request may still land
 * server-side after the race resolves. Callers own that semantics; every
 * current call site is either idempotent (OTP resend, upsert on user_id) or
 * verified by a later readiness check.
 */
export function raceWithTimeout<T>(
  promise: Promise<T>,
  ms: number,
  onTimeout: () => T,
): Promise<T> {
  if (!Number.isFinite(ms) || ms <= 0) return promise;
  let timer: ReturnType<typeof setTimeout>;
  const ceiling = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(onTimeout()), ms);
  });
  return Promise.race([promise, ceiling]).finally(() => clearTimeout(timer));
}
