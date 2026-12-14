import { emailApi } from '../../email';
import type { AssistantActionHandler } from '../../assistantActionsTypes';
import { EMAIL_RE, bodyToHtml } from './plainTextEmail';

/**
 * Governed bulk donor mailer: one reviewed message per recipient, sent through
 * the authenticated raw path of the `send-email` edge function (From is
 * server-locked to noreply@mindlight.studio).
 *
 * GOVERNANCE. `mailer-send` is a WRITE_ACTION and is not classified low/medium,
 * so `autonomyRequiresApproval` treats it as high-risk at EVERY autonomy level:
 * it always drafts to `phil_work_items` and only runs here from
 * `executeWorkItem` after a human approves — the same contract as
 * `stewardship-send` and `letter-send`, applied to a whole audience.
 *
 * WHAT WAS APPROVED IS WHAT SENDS. The payload carries fully RENDERED messages
 * (merge fields resolved per recipient at review time). This handler renders
 * nothing, so the text an approver read in the queue is byte-for-byte the text
 * each donor receives.
 *
 * PACING. `send-email` rate-limits non-service callers to 20/min, so sends run
 * sequentially with a spacing delay, and the recipient count is capped. A
 * 50-recipient mailer takes roughly three minutes; the approving tab stays open.
 *
 * PARTIAL FAILURE IS RECORDED AS EXECUTED. If some sends fail mid-run the
 * result still reports success with the failed recipients named, because a
 * `success: false` here leaves the work item re-runnable, and re-running a
 * partially delivered mailer would double-send everyone who already got it.
 * Only a run where NOTHING sent stays re-runnable.
 *
 * THE CONSENT GUARD ONLY RUNS IF WE NAME THE ORGANIZATION. `send-email` builds
 * its guard as `nonprofitId ? guardClient() : null`, and `nonprofitId` is read
 * from the request body only. This handler used to drop it (`_nonprofitId`) and
 * `RawEmailParams` had no field for it, so the audience path skipped the opt-out
 * check entirely and every message went out with `complianceFooterHtml({})`,
 * which returns an empty string: no unsubscribe link, no sender identification,
 * no List-Unsubscribe header. The guard was written, correct, and unreachable
 * from the one surface that fans out to a whole audience. Passing the id is what
 * makes it run, so it is load-bearing rather than informational.
 *
 * HELD IS NOT SENT, AND A 200 DOES NOT MEAN DELIVERED. `send-email` runs every
 * commercial recipient through the consent guard, and a recipient it holds
 * (opted out, no consent on file, or no mintable unsubscribe link) comes back
 * as HTTP 200 with `error: null` and a non-empty `held[]`. Reading only
 * `error` therefore counts a held recipient as delivered. That is not cosmetic:
 * `UNSUBSCRIBE_TOKEN_SECRET` being unset holds EVERY commercial recipient, so
 * the old accounting reported "Sent 50 donor notes" for a mailer that reached
 * nobody, and returned `success: true`, which sealed the work item so the real
 * send could never be retried. Held is now tallied separately from both sent
 * and failed, because its remedy is different: a failed address can be re-sent
 * individually, a held one must not be mailed until consent changes.
 */

/** Hard cap per mailer; the review step enforces the same number. */
export const MAILER_MAX_RECIPIENTS = 50;

/** Delay between sequential sends: ~18/min, under the 20/min caller limit. */
const SEND_SPACING_MS = 3400;

/** What actually happened to one recipient, as opposed to what HTTP said. */
export type MailerSendOutcome =
  { kind: 'sent' } | { kind: 'held'; reason: string } | { kind: 'failed'; error: string };

/**
 * Classify one `send-email` response envelope (`{ data, error }` from
 * `api.invoke`). Pure and exported so the three-way outcome is testable without
 * a network or an edge runtime.
 */
export function classifySendResponse(response: unknown): MailerSendOutcome {
  const envelope =
    response && typeof response === 'object' ? (response as Record<string, unknown>) : {};

  const error = envelope.error;
  if (error) {
    return { kind: 'failed', error: error instanceof Error ? error.message : String(error) };
  }

  // A 200 body from the commercial path is `{ sent, held, messageClass, law }`.
  const data =
    envelope.data && typeof envelope.data === 'object'
      ? (envelope.data as Record<string, unknown>)
      : null;
  const held = data && Array.isArray(data.held) ? data.held : [];
  if (held.length > 0) {
    const first = held[0] as { reason?: unknown } | null;
    const reason =
      first && typeof first.reason === 'string' && first.reason.trim().length > 0
        ? first.reason.trim()
        : 'This recipient has not consented to receive email from your organization.';
    return { kind: 'held', reason };
  }

  return { kind: 'sent' };
}

interface MailerMessage {
  to: string;
  name: string;
  subject: string;
  body: string;
}

function asMessages(raw: unknown): MailerMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out: MailerMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const m = item as Record<string, unknown>;
    const to = typeof m.to === 'string' ? m.to.trim() : '';
    const subject = typeof m.subject === 'string' ? m.subject.trim() : '';
    const body = typeof m.body === 'string' ? m.body : '';
    if (!EMAIL_RE.test(to) || subject.length === 0 || body.trim().length === 0) return null;
    out.push({ to, name: typeof m.name === 'string' ? m.name : '', subject, body });
  }
  return out;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const mailerHandlers: Record<string, AssistantActionHandler> = {
  'mailer-send': async (payload, nonprofitId) => {
    const messages = asMessages(payload.messages);
    if (!messages) {
      return {
        success: false,
        data: null,
        message:
          'The mailer draft is incomplete: every recipient needs a valid email, a subject, and a message body.',
      };
    }
    if (messages.length > MAILER_MAX_RECIPIENTS) {
      return {
        success: false,
        data: null,
        message: `This mailer has ${messages.length} recipients; the cap is ${MAILER_MAX_RECIPIENTS} per send. Split the audience and queue it again.`,
      };
    }

    const failed: { to: string; error: string }[] = [];
    const held: { to: string; reason: string }[] = [];
    let sent = 0;
    for (let i = 0; i < messages.length; i += 1) {
      const m = messages[i];
      try {
        const outcome = classifySendResponse(
          await emailApi.send({
            to: m.to,
            subject: m.subject,
            html: bodyToHtml(m.body),
            // Load-bearing. Without it `send-email` never builds its consent
            // guard, so an audience send skips the opt-out check and goes out
            // with an empty compliance footer. See RawEmailParams.
            nonprofitId,
          }),
        );
        if (outcome.kind === 'failed') failed.push({ to: m.to, error: outcome.error });
        else if (outcome.kind === 'held') held.push({ to: m.to, reason: outcome.reason });
        else sent += 1;
      } catch (err) {
        failed.push({ to: m.to, error: err instanceof Error ? err.message : String(err) });
      }
      if (i < messages.length - 1) await wait(SEND_SPACING_MS);
    }

    const audience = typeof payload.audienceLabel === 'string' ? payload.audienceLabel : '';
    const summary = { sent, held, failed, total: messages.length };

    if (sent === 0) {
      // Nothing was delivered, so re-running cannot double-send anyone. Leaving
      // the work item re-runnable is what lets the approver try again once the
      // consent state or the unsubscribe secret is fixed.
      if (held.length > 0 && failed.length === 0) {
        return {
          success: false,
          data: summary,
          message: `No notes were sent. All ${held.length} ${held.length === 1 ? 'recipient was' : 'recipients were'} held before sending: ${held[0].reason} Nobody received anything, so this mailer can be run again once that is resolved.`,
        };
      }
      return {
        success: false,
        data: summary,
        message: `No emails could be sent${failed[0] ? `: ${failed[0].error}` : '.'}`,
      };
    }

    if (held.length > 0 || failed.length > 0) {
      const heldNote =
        held.length > 0
          ? ` ${held.length} ${held.length === 1 ? 'was' : 'were'} held and not sent: ${held[0].reason}`
          : '';
      const failedNote =
        failed.length > 0
          ? ` Could not reach: ${failed.map((f) => f.to).join(', ')}. Those few can be re-sent individually from the donor worklist; re-approving this mailer would re-send everyone.`
          : '';
      return {
        success: true,
        data: summary,
        message: `Sent ${sent} of ${messages.length} donor notes${audience ? ` (${audience})` : ''}.${heldNote}${failedNote}`,
      };
    }

    return {
      success: true,
      data: summary,
      message: `Sent ${sent} donor ${sent === 1 ? 'note' : 'notes'}${audience ? ` to ${audience}` : ''}.`,
    };
  },
};
