/**
 * The credential shape of every connector that authenticates with a key the
 * organization pastes, rather than an OAuth redirect we broker.
 *
 * This exists because those four connectors were finished on the server and
 * unreachable in the product. `BloomerangAdapter.connect()` and friends validate
 * a key against the live provider, store it encrypted, and their `fullSync`
 * projects constituents and gifts through the shared canonical mappers into
 * `crm_contacts` and `donations`. None of that could ever run, because the only
 * screen that offered them raised an alert saying the screen could not collect a
 * key, and told the user to email us.
 *
 * The field names here are NOT display concerns. Each `name` is the exact param
 * key the adapter destructures in `connect()`, so a rename on either side breaks
 * the connection with a message about a missing credential. Verified against the
 * adapters rather than assumed:
 *   BloomerangAdapter    { apiKey }
 *   DonorPerfectAdapter  { apiKey }
 *   KindfulAdapter       { apiKey }
 *   NeonAdapter          { orgId, apiKey }   <- the only two-field provider
 *
 * Little Green Light is deliberately absent. It already has its own modal
 * (`LGLConnect`), and folding it in here would rewrite a working flow for
 * symmetry, which is not a reason.
 */

export interface ApiKeyField {
  /** Exact param key sent to `connect-provider`. Must match the adapter. */
  name: string;
  label: string;
  /** Render as a password input and never echo it back. */
  secret: boolean;
  placeholder: string;
  /** Optional one-line hint under the field. */
  hint?: string;
  /** Optional secondary field (e.g. Basic Auth account email when optional). */
  optional?: boolean;
}

export interface ApiKeyProviderSpec {
  /** Connector key, as used everywhere else (catalog, adapters, edge router). */
  key: string;
  /** Display name. Read from the catalog at render time, not duplicated here. */
  fields: ApiKeyField[];
}

/**
 * How the org obtains each credential lives in `connectWalkthroughs.ts`, keyed by
 * the same connector key.
 *
 * It used to live here, as a `whereToFind` sentence and a `docsUrl`, and it was
 * wrong for three of the four providers plus Little Green Light. Splitting it out
 * is what let Little Green Light share the same verified content while keeping
 * its own modal, and it keeps this file about one thing: the credential shape the
 * adapter destructures.
 */

const API_KEY_FIELD: ApiKeyField = {
  name: 'apiKey',
  label: 'API key',
  secret: true,
  placeholder: 'Paste your API key',
};

const basicSpec = (key: string, label: string, hint: string): ApiKeyProviderSpec => ({
  key,
  fields: [
    {
      name: 'apiUser',
      label,
      secret: false,
      placeholder: 'admin@yournonprofit.org',
      hint,
      optional: true,
    },
    API_KEY_FIELD,
  ],
});
const tokenSpec = (key: string, label: string, placeholder: string): ApiKeyProviderSpec => ({
  key,
  fields: [{ ...API_KEY_FIELD, label, placeholder }],
});

export const API_KEY_PROVIDER_SPECS: readonly ApiKeyProviderSpec[] = [
  { key: 'bloomerang', fields: [API_KEY_FIELD] },
  { key: 'donorperfect', fields: [API_KEY_FIELD] },
  tokenSpec('kindful', 'API token', 'Paste your API token'),
  {
    key: 'neoncrm',
    fields: [
      {
        name: 'orgId',
        // Neon's own docs put this on Settings > Organization Profile, in the
        // Account Information section. The hint here used to say it was "the
        // short name in your Neon web address", which was a guess at the
        // subdomain and sent people to the wrong screen for a value that has a
        // labelled home. The walkthrough carries the path.
        label: 'Organization ID',
        secret: false,
        placeholder: 'Your Neon organization ID',
        hint: 'Neon shows this on your Organization Profile, not in your web address.',
      },
      API_KEY_FIELD,
    ],
  },
  basicSpec(
    'donorbox',
    'Account email (Basic Auth)',
    'Use the account email listed next to your Donorbox API key.',
  ),
  tokenSpec('brex', 'API token', 'Paste your Brex user token'),
  {
    key: 'submittable',
    fields: [
      {
        name: 'apiUser',
        label: 'Account email',
        secret: false,
        placeholder: 'you@yournonprofit.org',
        hint: 'Submittable uses this email as the username and the API token as the password.',
      },
      API_KEY_FIELD,
    ],
  },
  tokenSpec('eventbrite', 'Private token', 'Paste your private token'),
  tokenSpec('monday', 'Personal / Workspace API v2 token', 'Paste your Monday.com API v2 token'),
  ...'ramp,givebutter,givebutter-crm,zeffy,mailerlite,jotform'
    .split(',')
    .map((key) => ({ key, fields: [API_KEY_FIELD] })),
] as const;

/** Connector keys that connect by pasted key. The one list callers branch on. */
export const API_KEY_PROVIDER_KEYS: readonly string[] = API_KEY_PROVIDER_SPECS.map((s) => s.key);

/** The spec for a connector key, or null when it does not connect by key. */
export function apiKeySpecFor(key: string | null | undefined): ApiKeyProviderSpec | null {
  if (!key) return null;
  const normalized = key.trim().toLowerCase();
  return API_KEY_PROVIDER_SPECS.find((spec) => spec.key === normalized) ?? null;
}

/**
 * Whether every field the adapter requires has a non-blank value.
 *
 * Pure and separate from the form so the submit gate is testable without a DOM.
 * Blank-but-present is the case that matters: Neon's `connect()` throws on a
 * missing `orgId` the same way it throws on a missing key, and a whitespace
 * string would sail past a bare truthiness check and fail server-side under a
 * message that reads like an outage.
 */
export function apiKeyValuesComplete(
  spec: ApiKeyProviderSpec,
  values: Record<string, string>,
): boolean {
  return spec.fields.every(
    (field) => field.optional || (values[field.name] ?? '').trim().length > 0,
  );
}

/**
 * The payload for `connect-provider`, trimmed. Only the fields the spec declares
 * are forwarded, so a stray key in form state can never reach the adapter.
 */
export function apiKeyConnectPayload(
  spec: ApiKeyProviderSpec,
  values: Record<string, string>,
): Record<string, string> {
  const payload: Record<string, string> = {};
  for (const field of spec.fields) {
    const trimmed = (values[field.name] ?? '').trim();
    if (!field.optional || trimmed.length > 0) {
      payload[field.name] = trimmed;
    }
  }
  return payload;
}
