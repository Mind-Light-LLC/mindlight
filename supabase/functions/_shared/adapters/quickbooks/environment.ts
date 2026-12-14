/**
 * Which Intuit environment this deployment talks to, and its API host. Moved
 * out of `QuickBooksAdapter` (`quickbooksEnv`, `apiBaseUrl`): both read only
 * configuration, never the adapter.
 */

/**
 * Which Intuit environment this connector talks to.
 *
 * Reads BOTH spellings on purpose. The prod secret was set as
 * QUICKBOOKS_ENVIRONMENT (which supabase/functions/README.md also documents)
 * while this code read only QUICKBOOKS_ENV, so every call silently fell
 * through to the sandbox default and synced a fake company file with no
 * error. Accepting either name removes the footgun rather than relying on
 * everyone remembering which one wins.
 */
export function quickbooksEnv(): string {
  return (
    Deno.env.get('QUICKBOOKS_ENV') ||
    Deno.env.get('QUICKBOOKS_ENVIRONMENT') ||
    'sandbox'
  ).trim();
}

export function quickbooksApiBaseUrl(): string {
  return quickbooksEnv() === 'production'
    ? 'https://quickbooks.api.intuit.com'
    : 'https://sandbox-quickbooks.api.intuit.com';
}
