import { emailApi } from '../../email';
import { financialsApi } from '../../financials';
import type { AssistantActionHandler } from '../../assistantActionsTypes';
// The draft is plain text (the gold staged card), not rich HTML like a letter;
// the shared helpers escape and paragraphize it for the raw email path.
import { EMAIL_RE, bodyToHtml } from './plainTextEmail';
// Phil's approved pledge, automation, interaction and follow-up edits
// (PHIL-EDIT-DONORS). None of them sends anything. Loaded on first approval so
// they stay out of eager api.js.
import { PLEDGE_STEWARDSHIP_TOOL_NAMES, lazyHandlers } from './donorEdits/lazy';

// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps Phil edit handlers out of eager api.js; they run only after a person approves the card.
const edit = () => import('./donorEdits/pledgeStewardshipHandlers');

function trimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export const stewardshipHandlers: Record<string, AssistantActionHandler> = {
  ...lazyHandlers(
    PLEDGE_STEWARDSHIP_TOOL_NAMES,
    async () => (await edit()).pledgeStewardshipHandlers,
  ),
  /**
   * Send a donor-stewardship note the org drafted (via Phil's `stewardship_draft`
   * skill) and approved in the donor-attention surface.
   *
   * GOVERNED: `stewardship-send` is a WRITE_ACTION and is not classified low/medium,
   * so `autonomyRequiresApproval` treats it as high-risk at EVERY autonomy level — it
   * always drafts to `phil_work_items` and only runs here from `executeWorkItem`
   * after a human approves. It never auto-fires from a model loop. This mirrors the
   * `letter-send` governance exactly.
   *
   * The send uses the authenticated raw path of the `send-email` edge function; the
   * From address is server-locked to `noreply@mindlight.studio` (brand). Sending as
   * the org's own display-name + Reply-To is a later on-behalf-of edge follow-up and
   * is intentionally NOT done here.
   */
  'stewardship-send': async (payload, _nonprofitId) => {
    const to = trimmed(payload.to);
    const subject = trimmed(payload.subject);
    const body = typeof payload.body === 'string' ? payload.body : '';
    const donationId = trimmed(payload.donationId);

    if (!EMAIL_RE.test(to)) {
      return { success: false, data: null, message: 'Add a valid recipient email before sending.' };
    }
    if (subject.length === 0) {
      return { success: false, data: null, message: 'Add a subject line before sending.' };
    }
    if (body.trim().length === 0) {
      return {
        success: false,
        data: null,
        message: 'The note is empty, so there is nothing to send.',
      };
    }

    const html = bodyToHtml(body);
    try {
      const response = await emailApi.send({ to, subject, html });
      const error =
        response && typeof response === 'object' ? (response as { error?: unknown }).error : null;
      if (error) {
        const detail = error instanceof Error ? error.message : String(error);
        return { success: false, data: null, message: `Could not send the note: ${detail}` };
      }
      if (donationId) {
        try {
          const trail = await financialsApi.markDonationThanked(donationId);
          if (!trail.error) {
            return {
              success: true,
              data: response,
              message: `Stewardship note sent to **${to}** and the gift was marked thanked.`,
            };
          }
          const detail = String((trail.error as { message?: unknown }).message ?? trail.error);
          return {
            success: true,
            data: response,
            message: `Stewardship note sent to **${to}**, but the thank-you trail could not update: ${detail}`,
          };
        } catch (trailError) {
          const detail = trailError instanceof Error ? trailError.message : String(trailError);
          return {
            success: true,
            data: response,
            message: `Stewardship note sent to **${to}**, but the thank-you trail could not update: ${detail}`,
          };
        }
      }
      return { success: true, data: response, message: `Stewardship note sent to **${to}**.` };
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return { success: false, data: null, message: `Could not send the note: ${detail}` };
    }
  },
};
