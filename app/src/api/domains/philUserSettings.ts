import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PHIL USER SETTINGS DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * One row per person in `public.phil_user_settings`, holding how Phil should
 * behave for them: tone, response length, proactivity, and three memory /
 * discovery switches.
 *
 * SCOPE IS THE PERSON, not the organization. These follow someone across every
 * workspace they belong to, which is why the table is keyed on `profile_id` and
 * carries no `nonprofit_id`. Org-wide guardrails (what Phil may read, remember
 * and act on) are a different surface with a different owner.
 *
 * Access is RLS-only: the four policies on the table are each
 * `profile_id = (select auth.uid())`, and `anon` holds no grant at all, so this
 * module never needs to pass a user id and could not read someone else's row if
 * it did.
 */

/** The four tones the edge has a directive for. Widening this needs a migration. */
export type PhilTone = 'professional' | 'conversational' | 'urgent' | 'clinical';
/** The three lengths the aware loop's LENGTH_RULES keys on. */
export type PhilResponseLength = 'concise' | 'balanced' | 'detailed';
/** How much Phil volunteers. Never a permission; writes stay approval-gated. */
export type PhilProactivity = 'minimal' | 'moderate' | 'proactive';

export type PhilUserSettings = {
  tone: PhilTone;
  responseLength: PhilResponseLength;
  proactivity: PhilProactivity;
  grantDiscovery: boolean;
  shortTermMemory: boolean;
  longTermMemory: boolean;
};

/**
 * The posture a person gets before they ever open the panel. These match the
 * column defaults in the migration AND the empty-directive branches in the edge
 * loop, so an untouched account produces the system prompt Phil had before
 * these settings were wired.
 */
export const PHIL_USER_SETTINGS_DEFAULTS: PhilUserSettings = {
  tone: 'professional',
  responseLength: 'concise',
  proactivity: 'moderate',
  grantDiscovery: true,
  shortTermMemory: true,
  longTermMemory: true,
};

type Row = {
  tone: string | null;
  response_length: string | null;
  proactivity: string | null;
  grant_discovery: boolean | null;
  short_term_memory: boolean | null;
  long_term_memory: boolean | null;
};

const TONES: PhilTone[] = ['professional', 'conversational', 'urgent', 'clinical'];
const LENGTHS: PhilResponseLength[] = ['concise', 'balanced', 'detailed'];
const PROACTIVITIES: PhilProactivity[] = ['minimal', 'moderate', 'proactive'];

/**
 * Narrow a stored value or fall back to the default.
 *
 * The column has a CHECK constraint, so an out-of-range value should be
 * impossible; this exists for the window where a newer client has written a
 * value an older one does not know, which would otherwise render as a blank
 * control and then be saved back as null.
 */
function oneOf<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  return typeof value === 'string' && (allowed as string[]).includes(value)
    ? (value as T)
    : fallback;
}

function fromRow(row: Row | null | undefined): PhilUserSettings {
  if (!row) return { ...PHIL_USER_SETTINGS_DEFAULTS };
  const d = PHIL_USER_SETTINGS_DEFAULTS;
  return {
    tone: oneOf(row.tone, TONES, d.tone),
    responseLength: oneOf(row.response_length, LENGTHS, d.responseLength),
    proactivity: oneOf(row.proactivity, PROACTIVITIES, d.proactivity),
    grantDiscovery: row.grant_discovery ?? d.grantDiscovery,
    shortTermMemory: row.short_term_memory ?? d.shortTermMemory,
    longTermMemory: row.long_term_memory ?? d.longTermMemory,
  };
}

export const philUserSettingsApi = {
  /**
   * The signed-in person's settings, or the defaults when they have no row yet.
   *
   * "No row" is the normal state for everyone who has never opened the panel,
   * so it resolves to defaults rather than an error. A genuine read FAILURE is
   * returned as an error, because silently substituting defaults there would
   * quietly reset how Phil talks to someone.
   */
  get: async (): Promise<{ data: PhilUserSettings | null; error: Error | null }> => {
    const r = await api.query('phil_user_settings', (q) =>
      q
        .select(
          'tone, response_length, proactivity, grant_discovery, short_term_memory, long_term_memory',
        )
        .limit(1),
    );
    if (r.error) return { data: null, error: r.error as Error };
    const rows = r.data as Row[] | null | undefined;
    return { data: fromRow(Array.isArray(rows) ? rows[0] : null), error: null };
  },

  /**
   * Write the person's settings, creating the row on first save.
   *
   * `profile_id` is passed explicitly because it is the primary key and the
   * INSERT policy's WITH CHECK compares it to `auth.uid()`: a mismatched id is
   * rejected by the database rather than trusted from here.
   */
  save: async (profileId: string, settings: PhilUserSettings): Promise<{ error: Error | null }> => {
    const r = await api.upsert('phil_user_settings', {
      profile_id: profileId,
      tone: settings.tone,
      response_length: settings.responseLength,
      proactivity: settings.proactivity,
      grant_discovery: settings.grantDiscovery,
      short_term_memory: settings.shortTermMemory,
      long_term_memory: settings.longTermMemory,
    });
    return { error: (r.error as Error) ?? null };
  },
};
