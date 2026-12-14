/**
 * The acting half of donor automations, and the governance line in code.
 *
 * A rule may NEVER send anything. There are exactly two writes below and both go
 * through `assistantActions.execute`, so both inherit the capability gate, the
 * work-item approval draft, and the audit entry that every other write in the
 * product gets:
 *
 *   create_task      -> `member-task-assign`. Posts a follow-up task to the
 *                       person who opened the workspace. It reaches nobody
 *                       outside the org.
 *   draft_thank_you  -> `stewardship-send`. That action is high-risk at every
 *                       autonomy level (see philAutonomy.riskTier), so
 *                       `assistantActions.execute` ALWAYS stores it as a pending
 *                       work item instead of running it. The note only leaves
 *                       the building when a human approves it in
 *                       Outreach > Sent & Pending.
 *
 * There is no third branch, and adding one that calls an email or SMS path
 * directly would break the promise the Automations surface makes in writing.
 *
 * A failure is reported, never swallowed and never recorded as fired: the caller
 * only writes a fired key for an action that actually succeeded, so a rule that
 * could not act today tries the same donor again tomorrow.
 */
import { assistantActions, intelligenceApi, type DonorAutomationRule } from '@api';
import { ACTION_CATALOG, describeRule } from './automationCatalog';
import type { AutomationMatch } from './automationModel';

/** Basic shape check; real deliverability is the mail provider's job. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface AutomationActionContext {
  nonprofitId: string;
  /** The signed-in viewer, who receives any task this rule posts. */
  viewerProfileId: string | null;
}

export interface AutomationActionOutcome {
  ok: boolean;
  /** One line a human can read in the rule row. Never a raw error object. */
  detail: string;
}

function donorLabel(match: AutomationMatch): string {
  return match.donor.name.trim() || match.donor.email.trim() || 'this donor';
}

/**
 * Ask Phil for the note. The same `stewardship_draft` skill the Today worklist
 * uses, addressed by unique email when there is one. An abstain, a block or an
 * empty turn queues NOTHING: a thank-you nobody wrote is not a thank-you.
 */
async function draftNote(
  nonprofitId: string,
  match: AutomationMatch,
): Promise<{ body: string; reason: string }> {
  const name = match.donor.name.trim();
  const email = match.donor.email.trim();
  const subject = email ? `${name || 'this donor'} (${email})` : name;
  // philV3TextTurn resolves `{ envelope: null, error }` rather than throwing, so
  // the error is read here: without it every Phil failure, from an exhausted
  // quota to a network drop, reads as the same shrug on the rule row.
  const { envelope, error } = await intelligenceApi.philV3TextTurn({
    nonprofitId,
    prompt: `Draft a short, warm thank-you message to ${subject}.`,
  });
  if (error) return { body: '', reason: error.message };
  if (envelope?.status !== 'completed') return { body: '', reason: '' };
  return { body: envelope.message.text.trim(), reason: '' };
}

async function runCreateTask(
  rule: DonorAutomationRule,
  match: AutomationMatch,
  ctx: AutomationActionContext,
): Promise<AutomationActionOutcome> {
  if (!ctx.viewerProfileId) {
    return { ok: false, detail: 'Sign in again before this rule can post a task.' };
  }
  const sentence = describeRule(rule.trigger_kind, rule.trigger_config, rule.action_kind);
  const result = await assistantActions.execute(
    'member-task-assign',
    {
      assignee_profile_id: ctx.viewerProfileId,
      title: `Follow up with ${donorLabel(match)}`,
      body: `${match.reason}\n\nPosted by your "${rule.name}" donor automation: ${sentence} Nothing was sent to the donor.`,
    },
    ctx.nonprofitId,
    { assistantKey: 'donors', origin: { kind: 'automation', label: rule.name } },
  );
  return {
    ok: result.success,
    detail: result.success ? `Task created for ${donorLabel(match)}.` : result.message,
  };
}

async function runDraftThankYou(
  rule: DonorAutomationRule,
  match: AutomationMatch,
  ctx: AutomationActionContext,
): Promise<AutomationActionOutcome> {
  const to = match.donor.email.trim();
  if (!EMAIL_RE.test(to)) {
    return {
      ok: false,
      detail: `No email on file for ${donorLabel(match)}, so no draft was queued.`,
    };
  }
  const { body, reason } = await draftNote(ctx.nonprofitId, match);
  if (!body) {
    return {
      ok: false,
      detail: reason
        ? `Phil could not draft a note for ${donorLabel(match)}, so nothing was queued: ${reason}`
        : `Phil could not draft a note for ${donorLabel(match)}, so nothing was queued.`,
    };
  }
  const subject = typeof rule.action_config?.subject === 'string' ? rule.action_config.subject : '';
  const result = await assistantActions.execute(
    'stewardship-send',
    { to, subject: subject.trim() || 'Thank you', body },
    ctx.nonprofitId,
    // The rule names itself on the draft. Without this the approval queue can
    // only say "Phil drafted this", which is true and useless to the person
    // deciding whether to send it.
    { assistantKey: 'stewardship', origin: { kind: 'automation', label: rule.name } },
  );
  return {
    ok: result.success,
    detail: result.success
      ? `Thank-you to ${donorLabel(match)} queued for approval. Nothing has been sent.`
      : result.message,
  };
}

/**
 * Run one rule's action for one matched donor. Returns whether it landed, which
 * is what the caller uses to decide whether the occurrence counts as fired.
 */
export async function runAutomationAction(
  rule: DonorAutomationRule,
  match: AutomationMatch,
  ctx: AutomationActionContext,
): Promise<AutomationActionOutcome> {
  if (!ACTION_CATALOG[rule.action_kind]) {
    return { ok: false, detail: 'This rule uses an action this version does not recognise.' };
  }
  try {
    return rule.action_kind === 'create_task'
      ? await runCreateTask(rule, match, ctx)
      : await runDraftThankYou(rule, match, ctx);
  } catch {
    return { ok: false, detail: `Could not act on ${donorLabel(match)}. It will be tried again.` };
  }
}
