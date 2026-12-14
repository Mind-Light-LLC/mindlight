import { emailApi } from '../../email';
import type { AssistantActionHandler } from '../../assistantActionsTypes';

/** Basic shape check; real deliverability is the mail provider's job. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function trimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export const letterHandlers: Record<string, AssistantActionHandler> = {
  /**
   * Send a letter the user drafted + edited in the Phil letter editor.
   *
   * GOVERNED: `letter-send` is a WRITE_ACTION and is not classified low/medium, so
   * `autonomyRequiresApproval` treats it as high-risk at EVERY autonomy level — it
   * always drafts to `phil_work_items` and only runs here from `executeWorkItem`
   * after a human approves. It never auto-fires from a model loop.
   *
   * The send uses the authenticated raw path of the `send-email` edge function; the
   * From address is server-locked to `noreply@mindlight.studio` (brand). Sending as
   * the org's own display-name + Reply-To is a later on-behalf-of edge follow-up and
   * is intentionally NOT done here.
   */
  'letter-send': async (payload, _nonprofitId) => {
    const to = trimmed(payload.to);
    const subject = trimmed(payload.subject);
    const html = typeof payload.html === 'string' ? payload.html : '';

    if (!EMAIL_RE.test(to)) {
      return { success: false, data: null, message: 'Add a valid recipient email before sending.' };
    }
    if (subject.length === 0) {
      return { success: false, data: null, message: 'Add a subject line before sending.' };
    }
    if (html.trim().length === 0) {
      return {
        success: false,
        data: null,
        message: 'The letter is empty, so there is nothing to send.',
      };
    }

    try {
      const response = await emailApi.send({ to, subject, html });
      const error =
        response && typeof response === 'object' ? (response as { error?: unknown }).error : null;
      if (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return { success: false, data: null, message: `Could not send the letter: ${detail}` };
      }
      return { success: true, data: response, message: `Letter sent to **${to}**.` };
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return { success: false, data: null, message: `Could not send the letter: ${detail}` };
    }
  },
};
