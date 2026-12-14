/**
 * Projecting one Phil turn into text messages (Edge / Deno runtime).
 *
 * THE PROBLEM THIS SOLVES, stated plainly. On the web a citation is a chip the
 * reader can open, and cite-or-strip means a figure that cannot trace to a row
 * is removed before anyone sees it. A text message has no chip. The lazy
 * projection, and the one the SMS gateway shipped for months, is to send the
 * prose and drop the evidence, which keeps the figure and discards the only
 * thing that made it trustworthy. That is not a smaller version of the web
 * answer. It is a different product with the safety removed.
 *
 * So this module makes three commitments, and every one of them can be read off
 * the code below:
 *
 *   1. A figure never travels without its source. When a turn cites rows, the
 *      projection appends a source line naming those sources in the reader's own
 *      vocabulary ("from your Donations and Grants records"). Not a link, not a
 *      row id, and never nothing.
 *   2. A rejected turn is never sent as an answer. `verdict.ok === false` means
 *      the validator refused the factual emit. The web surfaces that as a
 *      stripped answer; SMS says it could not verify and points at the
 *      workspace. It does NOT send the prose anyway.
 *   3. A staged action is announced, never approved. A text can say an action
 *      is waiting. It cannot be the thing that authorizes it: a phone number is
 *      a weak authenticator and a text is deliverable to a device someone else
 *      is holding. Whether that ever changes is a decision for the founder, not
 *      a default this module quietly picks. Until then the projection tells the
 *      person what is waiting and where to approve it.
 *
 * LENGTH. GSM-7 fits 160 characters standalone and 153 per part once a message
 * is concatenated, so a long answer either segments or truncates. This
 * segments, up to a cap, and when it must cut it says so and names where the
 * rest is. A silently truncated answer is worse than a short one because the
 * reader cannot tell which they got.
 *
 * Pure. No I/O, no provider, no DB, no env. No `any`. No em dashes.
 */

import type { PhilV3Citation, PhilV3CitationKind } from '../citation.ts';
import type { PhilV3EvidenceVerdict } from '../envelope.ts';
import { scrubInlineEgressTokens, scrubTier2ChannelEgress } from './channelDlp.ts';

/** Characters per part once a message is concatenated (GSM-7 UDH overhead). */
export const SMS_PART_CHARS = 153;

/**
 * How many parts one answer may occupy. Three is roughly a long paragraph and
 * is where a text stops reading like a text. Past it the reader gets a pointer
 * to the workspace instead of a wall.
 */
export const SMS_MAX_PARTS = 3;

/** Where a truncated or unverifiable answer sends the reader. */
export const SMS_WORKSPACE_POINTER = 'Full answer in your workspace: mindlight.studio';

/**
 * Where a staged action is reviewed. `/dashboard` opens the signed-in person's
 * workspace and `?tab=home` is Home, whose "Needs you" inbox lists Phil's
 * actions awaiting approval (`src/features/home/HomeNeedsYouInbox.tsx`).
 */
export const SMS_APPROVALS_LINK = 'https://mindlight.studio/dashboard?tab=home';

/** How many staged items a text names before it counts the rest. */
export const SMS_STAGED_NAMED_MAX = 3;

/** How long one staged item's title may run in a text. */
export const SMS_STAGED_TITLE_CHARS = 60;

/**
 * What each citation kind is CALLED by the person reading the text.
 *
 * Deliberately the product's own vocabulary, not the table names: someone
 * reading a text on a bus needs "your Donations records", not
 * `financial_transactions`. Every kind in `PHIL_CITATION_KINDS` appears here,
 * and `sourceLabelsFor` falls back rather than throwing on a kind added later,
 * because a citation kind nobody mapped must still produce a source line.
 */
const SOURCE_LABEL: Record<PhilV3CitationKind, string> = {
  ledger: 'your Mission Ledger',
  program: 'your Programs',
  outcome: 'your Outcomes',
  opportunity: 'grant opportunities',
  chunk: 'your uploaded documents',
  foundation: 'funder records',
  user: 'this conversation',
  financial: 'your Finance records',
  donation: 'your Donations',
  event: 'your Events',
  campaign: 'your Campaigns',
  team: 'your Team records',
  nonprofit: 'your organization profile',
  web: 'the public web',
  sector: 'sector research',
  transaction: 'your Finance records',
  grant_allocation: 'your grant allocations',
  grant: 'your grants on the books',
  past_answer: 'your past grant answers',
  assertion: 'your organization records',
  grant_application: 'your grant applications',
  fund: 'your funds',
  budget: 'your budgets',
  aggregate: 'your workspace totals',
};

/** Distinct human source names for a citation set, in first-seen order. */
export function sourceLabelsFor(citations: readonly PhilV3Citation[]): string[] {
  const seen: string[] = [];
  for (const citation of citations) {
    const label = SOURCE_LABEL[citation.kind] ?? 'your workspace records';
    if (!seen.includes(label)) seen.push(label);
  }
  return seen;
}

/** "from your Donations", "from your Donations and Grants", "from 3 of your records". */
export function sourceLineFor(citations: readonly PhilV3Citation[]): string {
  const labels = sourceLabelsFor(citations);
  if (labels.length === 0) return '';
  if (labels.length === 1) return `From ${labels[0]}.`;
  if (labels.length === 2) return `From ${labels[0]} and ${labels[1]}.`;
  // Past two the line is longer than the fact it is attributing. Name the first
  // two and count the rest, which is still a real answer to "says who".
  return `From ${labels[0]}, ${labels[1]} and ${labels.length - 2} more of your records.`;
}

/** The turn as this module needs it. A subset of `PhilMessage` plus the staged count. */
export interface SmsProjectionInput {
  /** The answer prose the loop produced (already cite-or-stripped). */
  text: string;
  citations: readonly PhilV3Citation[];
  verdict: PhilV3EvidenceVerdict;
  /** How many actions this turn STAGED for approval. Announced, never approved here. */
  stagedActionCount: number;
  /**
   * The staged actions themselves, when the caller has them, so the text can
   * name each one. Absent or empty falls back to the count alone.
   */
  stagedActions?: readonly SmsStagedAction[];
  /** When true, withhold record prose and send only a zero-PHI workspace pointer. */
  readonly hipaaOrConfidentialMode?: boolean;
}

/** One staged action as a text names it: a one-line title plus optional workItemId. */
export interface SmsStagedAction {
  readonly title: string;
  readonly workItemId?: string | null;
}

const WORK_ITEM_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Return a normalized RFC 4122 UUID `workItemId`, or null when absent or invalid. */
export function normalizeWorkItemId(workItemId?: string | null): string | null {
  const trimmed = typeof workItemId === 'string' ? workItemId.trim() : '';
  return WORK_ITEM_UUID_RE.test(trimmed) ? trimmed : null;
}

/** Return the first valid queued `phil_work_items.id` from a turn's staged actions. */
export function firstStagedWorkItemId(stagedActions?: readonly SmsStagedAction[]): string | null {
  for (const action of stagedActions ?? []) {
    const id = normalizeWorkItemId(action.workItemId);
    if (id) return id;
  }
  return null;
}

/** Build the 1-tap authenticated mobile web approval link for a staged work item. */
export function buildWorkItemApprovalLink(workItemId?: string | null): string {
  const normalized = normalizeWorkItemId(workItemId);
  if (!normalized) return SMS_APPROVALS_LINK;
  return `${SMS_APPROVALS_LINK}&workItem=${encodeURIComponent(normalized)}`;
}

/**
 * Map envelope staged `TaskActionV1` items onto `SmsStagedAction[]`, reading
 * `workItemId` from action metadata, groundingRefs, args, draftAction, or a
 * resolved fallback ID.
 */
export function mapTaskActionsToStagedActions(
  taskActions: ReadonlyArray<{
    readonly intent: string;
    readonly groundingRefs?: Readonly<Record<string, string | null | undefined>>;
    readonly args?: Readonly<Record<string, unknown>>;
  }>,
  draftAction?: Readonly<Record<string, unknown>> | null,
  fallbackWorkItemId?: string | null,
): SmsStagedAction[] {
  const draftId = normalizeWorkItemId(
    typeof draftAction?.workItemId === 'string'
      ? draftAction.workItemId
      : typeof draftAction?.work_item_id === 'string'
        ? draftAction.work_item_id
        : null,
  );
  const fallback = normalizeWorkItemId(fallbackWorkItemId);
  return taskActions.map((action, index) => {
    const direct = (action as { readonly workItemId?: unknown }).workItemId;
    const fromAction = normalizeWorkItemId(
      typeof direct === 'string'
        ? direct
        : (action.groundingRefs?.workItemId ??
            action.groundingRefs?.work_item_id ??
            (typeof action.args?.workItemId === 'string'
              ? action.args.workItemId
              : typeof action.args?.work_item_id === 'string'
                ? action.args.work_item_id
                : null)),
    );
    const workItemId = fromAction ?? (index === 0 ? (draftId ?? fallback) : null);
    return workItemId ? { title: action.intent, workItemId } : { title: action.intent };
  });
}

export interface SmsProjection {
  /** The message bodies to send, in order. Never empty. */
  parts: string[];
  /** True when the answer did not fit and the reader was told so. */
  truncated: boolean;
  /**
   * True when the projection refused to send the prose: the validator rejected
   * the factual emit, so there is no verified answer to text.
   */
  withheld: boolean;
}

/**
 * Was the factual emit rejected?
 *
 * `enforced: false` is NOT a rejection: it means the turn made no factual claim
 * needing evidence (a greeting, a definition), and those are perfectly safe to
 * text. Only an ENFORCED verdict that came back `ok: false` withholds. Reading
 * `!ok` alone would silence every harmless turn, which is how a safety rule
 * gets switched off for being too noisy.
 */
export function shouldWithhold(verdict: PhilV3EvidenceVerdict): boolean {
  return verdict.enforced === true && verdict.ok === false;
}

/** Collapse the prose to something a text message can carry: one line, no markdown. */
export function flattenForSms(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*[|].*$/gm, ' ')
    .replace(/[*_`#>]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Split a body into SMS-sized parts on word boundaries. Never splits mid-word. */
export function segment(body: string, partChars: number = SMS_PART_CHARS): string[] {
  const trimmed = body.trim();
  if (trimmed.length === 0) return [];
  if (trimmed.length <= partChars) return [trimmed];
  const parts: string[] = [];
  let rest = trimmed;
  while (rest.length > partChars) {
    const window = rest.slice(0, partChars + 1);
    const cut = window.lastIndexOf(' ');
    // A single word longer than a part has no boundary to cut on; hard-cut it
    // rather than loop forever.
    const at = cut > 0 ? cut : partChars;
    parts.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest.length > 0) parts.push(rest);
  return parts;
}

function oneLineTitle(title: string): string {
  const scrubbed = scrubInlineEgressTokens(title).text;
  const flat = flattenForSms(scrubbed).replace(/[.\s]+$/, '');
  if (flat.length === 0) return 'An action from Phil';
  if (flat.length <= SMS_STAGED_TITLE_CHARS) return flat;
  const cut = flat.slice(0, SMS_STAGED_TITLE_CHARS - 3);
  const space = cut.lastIndexOf(' ');
  return `${(space > 20 ? cut.slice(0, space) : cut).trim()}...`;
}

/**
 * The line that announces staged actions: each one named, then where to review
 * it. It never asks for a reply. Approval happens in the workspace only, and a
 * reply like YES is a carrier consent keyword, not an approval.
 */
export function stagedLineFor(
  input: Pick<SmsProjectionInput, 'stagedActionCount' | 'stagedActions'>,
): string {
  const rawActions = input.stagedActions ?? [];
  const items = rawActions.map((item) => oneLineTitle(item.title));
  const count = Math.max(input.stagedActionCount, items.length);
  if (count === 0) return '';
  const approvalLink = buildWorkItemApprovalLink(firstStagedWorkItemId(rawActions));
  const where = `Review and approve in your workspace: ${approvalLink}`;
  if (items.length === 0) {
    return count === 1
      ? `I have one action waiting for your approval. ${where}`
      : `I have ${count} actions waiting for your approval. ${where}`;
  }
  if (count === 1) return `Waiting for your approval: ${items[0]}. ${where}`;
  const named = items.slice(0, SMS_STAGED_NAMED_MAX);
  const list = named.map((title, index) => `${index + 1}) ${title}.`).join(' ');
  const rest = count - named.length;
  const more = rest > 0 ? ` And ${rest} more.` : '';
  return `${count} actions waiting for your approval: ${list}${more} ${where}`;
}

/**
 * Project one turn into the messages to send.
 *
 * Order is deliberate: withheld beats truncation beats content. There is no
 * path that emits a figure whose evidence was rejected, and no path that drops
 * the source line while keeping the prose, because the source line is appended
 * to the body BEFORE segmentation and the truncation notice replaces content
 * rather than the attribution.
 */
export function projectTurnToSms(input: SmsProjectionInput): SmsProjection {
  const stagedCount = Math.max(input.stagedActionCount, (input.stagedActions ?? []).length);
  const approvalLink = buildWorkItemApprovalLink(firstStagedWorkItemId(input.stagedActions));
  if (input.hipaaOrConfidentialMode === true) {
    const dlp = scrubTier2ChannelEgress({
      text: input.text,
      hipaaOrConfidentialMode: true,
      workspaceLink: approvalLink,
      stagedActionCount: stagedCount,
      citationCount: input.citations.length,
    });
    return { parts: segment(dlp.text), truncated: false, withheld: true };
  }

  if (shouldWithhold(input.verdict)) {
    return {
      parts: [
        `I could not verify that against your records, so I am not going to guess. ${SMS_WORKSPACE_POINTER}`,
      ],
      truncated: false,
      withheld: true,
    };
  }

  const dlp = scrubTier2ChannelEgress({
    text: input.text,
    workspaceLink: approvalLink,
    stagedActionCount: stagedCount,
    citationCount: input.citations.length,
  });
  if (dlp.pointerOnly) {
    return { parts: segment(dlp.text), truncated: false, withheld: true };
  }

  const prose = flattenForSms(dlp.text);
  const source = sourceLineFor(input.citations);
  const staged = stagedLineFor(input);

  // The suffix is what must survive truncation, so it is measured first and the
  // prose is fitted around it.
  const suffix = [source, staged].filter((piece) => piece.length > 0).join(' ');
  const budget = SMS_PART_CHARS * SMS_MAX_PARTS;

  if (prose.length === 0) {
    const only = suffix.length > 0 ? suffix : 'I do not have an answer for that yet.';
    return { parts: segment(only), truncated: false, withheld: false };
  }

  const joined = suffix.length > 0 ? `${prose} ${suffix}` : prose;
  if (joined.length <= budget) {
    return { parts: segment(joined), truncated: false, withheld: false };
  }

  // Too long. Keep the attribution and the pointer, cut the prose to fit.
  const tail = [suffix, SMS_WORKSPACE_POINTER].filter((piece) => piece.length > 0).join(' ');
  const room = budget - tail.length - 2;
  if (room <= 0) {
    // The attribution alone fills the budget. Send it rather than the prose:
    // "here is where to look" is a true short answer, a half-sentence is not.
    return { parts: segment(tail), truncated: true, withheld: false };
  }
  const head = segment(prose, room)[0] ?? '';
  return {
    parts: segment(`${head} ${tail}`),
    truncated: true,
    withheld: false,
  };
}
