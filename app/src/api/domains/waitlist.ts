/**
 * @module api/domains/waitlist
 *
 * Single write path for the public pre-launch waitlist. Inserts into
 * `public.waitlist_signups` via the anon browser client. The table is
 * write-only from anon (no SELECT policy for anon), so this intentionally does
 * NOT chain `.select()` onto the insert.
 *
 * Components must reach this through the `@api` barrel, never `@lib/supabaseClient`.
 */
import { supabase } from '@lib/supabaseClient';
import type { Database } from '@/types/supabase';

type WaitlistInsert = Database['public']['Tables']['waitlist_signups']['Insert'];

/** The two front doors that route to the waitlist. */
export type WaitlistPersona = 'donor' | 'funder';

export interface JoinWaitlistArgs {
  email: string;
  persona: WaitlistPersona | null;
  name?: string;
  note?: string;
}

export interface JoinWaitlistResult {
  ok: boolean;
  error?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Validate and record a waitlist signup. Returns a tagged result, never throws. */
export async function joinWaitlist(args: JoinWaitlistArgs): Promise<JoinWaitlistResult> {
  const email = args.email.trim();
  if (!EMAIL_RE.test(email) || email.length > 320) {
    return { ok: false, error: 'Enter a valid email address.' };
  }

  if (!supabase) {
    return { ok: false, error: 'Waitlist is unavailable right now. Please try again later.' };
  }

  const name = args.name?.trim();
  const note = args.note?.trim();

  const payload: WaitlistInsert = {
    email,
    persona: args.persona,
    name: name ? name : null,
    note: note ? note : null,
    source: 'homepage_persona_door',
  };

  try {
    const { error } = await supabase.from('waitlist_signups').insert(payload);
    if (error) {
      return { ok: false, error: 'Could not join the waitlist. Please try again.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not join the waitlist. Please try again.' };
  }
}
