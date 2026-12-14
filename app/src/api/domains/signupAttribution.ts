/**
 * @module api/domains/signupAttribution
 *
 * Single write path for the onboarding question "where did you hear about us".
 * Upserts one row per user into `public.signup_attribution` through the signed-in
 * browser client. RLS scopes every verb to `user_id = auth.uid()`, so this cannot
 * write another person's row even if handed one.
 *
 * `user_id` is resolved here from the session rather than taken as an argument,
 * and it is written explicitly rather than left to the column's `auth.uid()`
 * default, because the value is also the upsert's conflict target. Naming it in
 * the payload is what makes "answer twice" revise one row instead of depending
 * on how PostgREST composes ON CONFLICT for a defaulted column.
 *
 * Interim types: `signup_attribution` is created by the
 * `20260806164406_signup_attribution` migration and is not in the generated
 * `Database` type until that migration is applied to the linked project and
 * `npm run types:supabase` has run. The structurally-typed upsert view below
 * avoids `any` in the meantime; replace `SignupAttributionInsert` with
 * `Database['public']['Tables']['signup_attribution']['Insert']` once the
 * generated type lands.
 *
 * This is best-effort by contract. Onboarding must never stall on a marketing
 * metric, so the caller is expected to continue on `{ ok: false }`, and this
 * function never throws.
 *
 * Components must reach this through the `@api` barrel, never `@lib/supabaseClient`.
 */
import { api } from '../client';
import { raceWithTimeout } from '@lib/boundedWait';

/**
 * Ceiling on the upsert round-trip. Best-effort by contract (see above), but
 * "best effort" only holds if the attempt itself is bounded.
 */
const ATTRIBUTION_TIMEOUT_MS = 8_000;

/** Cap mirrors `signup_attribution_detail_text_check`. */
const DETAIL_TEXT_MAX = 200;

/** Cap mirrors `signup_attribution_detail_check`, which pins slug shape. */
const DETAIL_MAX = 40;

export interface RecordSignupAttributionArgs {
  /** Top-level channel key. Must be one of the DB CHECK vocabulary. */
  channel: string;
  /** Second-level source key, or null when the channel has no enumerable set. */
  detail?: string | null;
  /** Free-text answer. Trimmed and capped here as well as by the caller. */
  detailText?: string | null;
}

export interface RecordSignupAttributionResult {
  ok: boolean;
  /** Present on failure. For telemetry only; never shown to the person. */
  error?: string;
}

/** The row this module writes. Local until the generated type lands. */
interface SignupAttributionInsert {
  user_id: string;
  channel: string;
  detail: string | null;
  detail_text: string | null;
}

/**
 * Structurally-typed view of the query builder for the not-yet-generated table.
 * Localized and narrow (no `any`); remove when the generated type lands.
 */
interface SignupAttributionUpsertResult {
  error: { message: string } | null;
}
interface SignupAttributionTable {
  upsert(
    payload: SignupAttributionInsert,
    options: { onConflict: string },
  ): PromiseLike<SignupAttributionUpsertResult>;
}
interface SignupAttributionClient {
  from(table: 'signup_attribution'): SignupAttributionTable;
}

function orNull(value: string | null | undefined, max: number): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

/**
 * Record how this person heard about Mind Light. Idempotent: `user_id` carries a
 * unique index, so answering twice revises the one row rather than piling up
 * duplicates from a double click or a retry.
 *
 * Returns a tagged result and never throws. `{ ok: false }` when the session has
 * not settled yet, which is a real state in the post-verification window this is
 * asked in, and the caller's cue to retry rather than to show an error.
 */
export async function recordSignupAttribution(
  args: RecordSignupAttributionArgs,
): Promise<RecordSignupAttributionResult> {
  const channel = args.channel?.trim();
  if (!channel) return { ok: false, error: 'channel is required' };

  try {
    const userId = await currentUserId();
    if (!userId) return { ok: false, error: 'no session' };

    const payload: SignupAttributionInsert = {
      user_id: userId,
      channel,
      detail: orNull(args.detail, DETAIL_MAX),
      detail_text: orNull(args.detailText, DETAIL_TEXT_MAX),
    };

    const client = api.supabase as unknown as SignupAttributionClient;
    // Bounded: the chain's Continue button sits on this await and the
    // concierge mount is gated behind it, so an open-ended upsert could hold
    // the entire signup. The write is an upsert on user_id, so a timed-out
    // attempt that lands late is harmless.
    const { error } = await raceWithTimeout(
      Promise.resolve(client.from('signup_attribution').upsert(payload, { onConflict: 'user_id' })),
      ATTRIBUTION_TIMEOUT_MS,
      () => ({ error: { message: 'signup_attribution upsert timed out' } }),
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'upsert failed' };
  }
}
