/**
 * One phrasing for "this invitation did not go out", shared by every invite
 * surface (Team directory, bulk invite, Phil onboarding).
 *
 * Why this exists: `api.invoke` RESOLVES with `{ data: null, error }` when an
 * edge function fails. It does not throw. Call sites that awaited it inside a
 * try/catch and never read `error` therefore counted every failure as a send,
 * and told the inviter "Invitation sent" for mail that was never accepted. An
 * invitation that was not delivered must never read as one that was.
 *
 * The server's own message is preserved whenever it wrote one on purpose
 * (already pending, tier refused, provider refused), because "please try again"
 * is exactly the phrasing that hid the failure in the first place.
 */
export function describeInviteFailure(email: string, error: unknown): string {
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : '';
  const detail = raw.trim();
  return detail
    ? `Invitation to ${email} was NOT sent: ${detail}`
    : `Invitation to ${email} was NOT sent, and no email went out. Please retry, or contact support@mindlight.studio if it keeps failing.`;
}
