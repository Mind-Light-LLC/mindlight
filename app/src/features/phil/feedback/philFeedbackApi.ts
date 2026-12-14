import { supabase } from '@lib/supabaseClient'; // eslint-disable-line no-restricted-imports -- writes phil_feedback and reads the session user; T507 moves both into src/api

/**
 * Client helper to write a feedback signal for a Phil turn.
 * Signal-only — never affects live responses. See
 * `docs/engineering/PHIL_HARNESS.md` for the harness plan and
 * `supabase/migrations/20260422120000_phil_feedback.sql` for the table.
 */

export type PhilFeedbackRating = -1 | 0 | 1;
export type PhilFeedbackTag =
  'tone' | 'correctness' | 'hallucination' | 'action_ok' | 'safety' | 'other';

export interface WritePhilFeedbackArgs {
  nonprofitId: string;
  /** At least one of these three must be supplied (enforced by table CHECK). */
  assistantRunId?: string | null;
  conversationId?: string | null;
  messageId?: string | null;
  rating: PhilFeedbackRating;
  tag?: PhilFeedbackTag | null;
  note?: string | null;
  /** The text the user actually sent instead of Phil's draft (gold signal). */
  editAppliedText?: string | null;
  metadata?: Record<string, unknown>;
}

export interface WritePhilFeedbackResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export async function writePhilFeedback(
  args: WritePhilFeedbackArgs,
): Promise<WritePhilFeedbackResult> {
  const {
    nonprofitId,
    assistantRunId = null,
    conversationId = null,
    messageId = null,
    rating,
    tag = null,
    note = null,
    editAppliedText = null,
    metadata = {},
  } = args;

  if (!nonprofitId) {
    return { ok: false, error: 'nonprofitId is required.' };
  }
  if (!assistantRunId && !conversationId && !messageId) {
    return {
      ok: false,
      error: 'At least one of assistantRunId, conversationId, or messageId is required.',
    };
  }

  try {
    const authClient = supabase?.auth;
    let profileId: string | null = null;
    if (typeof authClient?.getSession === 'function') {
      const { data: sessionData, error: sessionError } = await authClient.getSession();
      if (!sessionError) {
        profileId = sessionData?.session?.user?.id || null;
      }
    } else if (typeof authClient?.getUser === 'function') {
      const { data: authData, error: authError } = await authClient.getUser();
      if (!authError) {
        profileId = authData?.user?.id || null;
      }
    }

    const { data, error } = await supabase
      .from('phil_feedback')
      .insert({
        nonprofit_id: nonprofitId,
        profile_id: profileId,
        assistant_run_id: assistantRunId,
        conversation_id: conversationId,
        message_id: messageId,
        rating,
        tag,
        note,
        edit_applied_text: editAppliedText,
        metadata,
      })
      .select('id')
      .single();

    if (error) {
      return { ok: false, error: error.message || 'Failed to write feedback.' };
    }

    return { ok: true, id: (data as { id?: string } | null)?.id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to write feedback.',
    };
  }
}
