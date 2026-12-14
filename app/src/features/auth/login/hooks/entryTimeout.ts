/**
 * A ceiling on how long the login form waits for the network.
 *
 * Added 2026-09-22, after the production database stopped accepting connections and
 * the sign-in button sat on "Continuing..." indefinitely. The SSO probe already
 * failed open on an ERROR, but a request that never answers is not an error, so the
 * fail-open path never ran. A timeout turns the hang into the error that path expects.
 */

/** The SSO probe is one indexed lookup; `anon` statements are capped at 3 s server side. */
export const SSO_LOOKUP_TIMEOUT_MS = 8_000;

/** Sending a code goes through GoTrue and the mail provider, so it gets more room. */
export const EMAIL_CODE_TIMEOUT_MS = 20_000;

export const SIGN_IN_UNREACHABLE =
  'Sign-in is not responding right now. Please try again in a moment.';

export class EntryTimeoutError extends Error {
  constructor(message: string = SIGN_IN_UNREACHABLE) {
    super(message);
    this.name = 'EntryTimeoutError';
  }
}

/** Resolve with `work`, or reject with EntryTimeoutError once `ms` has passed. */
export function withEntryTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new EntryTimeoutError()), ms);
  });
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer));
}
