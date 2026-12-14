/**
 * Governed draft action and review-card staging for Phil assist turns (Edge / Deno).
 *
 * Ensures that when Phil drafts a donor thank-you email, grant renewal outreach
 * email, supporter outreach email, or board update, the envelope carries a
 * structured, human-reviewable `draftAction` and editable `PhilV3Card` (`kind: 'draft'`)
 * for Review -> Approve -> Send/Save. Never auto-sends or executes any write.
 *
 * Pure module: no I/O, no provider, no DB, no `any`, no em dashes.
 */

import { boundCard, type PhilV3Card, type PhilV3CardField } from '../philV3/cards.io.ts';
import { isPhilV3Citation, type PhilV3Citation } from '../philV3/citation.ts';
import type { TaskActionV1 } from '../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../lam/taskActionVersion.ts';

export type GovernedDraftKind =
  'donor_thank_you' | 'grant_renewal' | 'outreach_email' | 'board_update';

export type GovernedDraftChannel = 'email' | 'board_update';

export interface ExtractedDraftContent {
  readonly subject: string;
  readonly recipient: string;
  readonly body: string;
}

export interface StageGovernedDraftInput {
  readonly question: string;
  readonly answerText: string;
  readonly citations: readonly PhilV3Citation[];
  readonly carriedCards: readonly PhilV3Card[];
  readonly existingDraftAction: Record<string, unknown> | null;
  readonly idPrefix: string;
  readonly fallbackNonprofitId?: string | null;
}

export interface StagedGovernedDraftResult {
  readonly draftAction: Record<string, unknown>;
  readonly card: PhilV3Card | null;
}

interface DraftMeta {
  readonly title: string;
  readonly summary: string;
  readonly channel: GovernedDraftChannel;
  readonly defaultSubject: string;
  readonly defaultRecipient: string;
  readonly recipientLabel: string;
  readonly openTarget: string;
  readonly openLabel: string;
}

const REVIEW_MAIL_SUMMARY =
  'Staged for human review and approval. Edit any field below before saving or sending from your own mail.';

// prettier-ignore
const meta = (title: string, summary: string, channel: GovernedDraftChannel, defaultSubject: string, defaultRecipient: string, recipientLabel: string, openTarget: string, openLabel: string): DraftMeta => ({ title, summary, channel, defaultSubject, defaultRecipient, recipientLabel, openTarget, openLabel });

// prettier-ignore
const DRAFT_META: Readonly<Record<GovernedDraftKind, DraftMeta>> = {
  donor_thank_you: meta('Donor thank-you email draft', REVIEW_MAIL_SUMMARY, 'email', 'Thank you for your generous support', 'Recent Donor', 'Recipient', 'donors:today', 'Open Donors'),
  grant_renewal: meta('Grant renewal outreach email draft', 'Staged for human review and approval. Edit any field below before saving or sending to the funder.', 'email', 'Grant renewal update and next steps', 'Program Officer', 'Recipient', 'grants:applications', 'Open Grants'),
  outreach_email: meta('Outreach email draft', REVIEW_MAIL_SUMMARY, 'email', 'Outreach update', 'Recipient', 'Recipient', 'donors:today', 'Open Donors'),
  board_update: meta('Board update draft', 'Staged for human review and approval. Edit any field below before sharing with your board.', 'board_update', 'Board fundraising update', 'Board of Directors', 'Audience', 'financials', 'Open Financials'),
};

const BODY_MAX_CHARS = 4000;
const SUBJECT_MAX_CHARS = 180;
const RECIPIENT_MAX_CHARS = 120;

/** Explicit drafting / composing verb required to stage a draft from a user prompt. */
const DRAFT_VERB_RE = /\b(?:draft|write|compose|prepare|pen|craft|put\s+together)\b/i;

/** Advice or lookup questions that ask ABOUT drafting rather than requesting a draft. */
const ADVICE_OR_LOOKUP_RE =
  /^\s*(?:how\s+(?:do|should|can|would)\s+(?:i|we)|what\s+(?:should|makes|is|are)|why\s+(?:should|do|is)|when\s+(?:should|do)|which\s+|who\s+|list\s+|show\s+me\s+(?:our|the)|summarize\s+(?:our|the)\s+(?:recent|last|past)?\s*(?:donations?|gifts?|grants?|board\s+meeting)|tell\s+me\s+about)\b/i;

const DONOR_THANK_YOU_RE =
  /\b(?:thank[-\s]?you|stewardship|acknowledg(?:e)?ment|appreciation)\b[^.?!\n]{0,60}\b(?:email|note|letter|message|draft)\b|\b(?:email|note|letter|message)\b[^.?!\n]{0,60}\b(?:thank(?:ing|\s*you)?|donor|supporter)\b/i;

const GRANT_RENEWAL_RE =
  /\b(?:grant\s+renewal|renewal\s+outreach|funder\s+(?:outreach|renewal|follow[-\s]?up)|program\s+officer)\b[^.?!\n]{0,60}\b(?:email|note|letter|message|outreach|draft)\b|\b(?:email|note|letter|message)\b[^.?!\n]{0,60}\b(?:grant\s+renewal|funder|program\s+officer)\b/i;

const BOARD_UPDATE_RE =
  /\b(?:board\s+(?:update|brief(?:ing)?|memo|email|note|summary|report\s+update)|update\s+(?:for|to)\s+(?:the\s+|our\s+)?board)\b/i;

const OUTREACH_EMAIL_RE =
  /\b(?:outreach|follow[-\s]?up|donor|supporter|sponsor|partner|funder|volunteer|stakeholder|community)\b[^.?!\n]{0,50}\b(?:email|letter)\b|\b(?:email|letter)\b[^.?!\n]{0,40}\b(?:to|for)\s+(?:a|an|our|the)\s+(?:donor|supporter|funder|partner|sponsor|volunteer|board)\b/i;

const DRAFT_REVISION_RE =
  /\b(?:make\s+it\s+(?:shorter|longer|warmer|more\s+formal|more\s+casual|punchier|tighter|friendlier|brief(?:er)?|concise)|shorten\s+(?:it|the\s+(?:draft|email|note|letter|update|message))|tighten\s+(?:it|the\s+(?:draft|email|note|letter|update|message))|(?:revise|rewrite|edit|update|tweak|polish|adjust|personalize|tailor)\s+(?:it|that|this|the\s+(?:draft|email|note|letter|update|message))|address\s+it\s+to\b|change\s+the\s+(?:subject|greeting|tone|recipient|closing|sign[-\s]?off))\b/i;

const REVISION_BOARD_HINT_RE = /\b(?:board\s+(?:members?|directors?|update|fundraising))\b/i;
const REVISION_RENEWAL_HINT_RE =
  /\b(?:grant\s+renewal|renewal\s+cycle|program\s+officer|funder)\b/i;
const REVISION_THANK_YOU_HINT_RE =
  /\b(?:thank\s+you\s+(?:so\s+much\s+)?for\s+your\s+(?:recent\s+)?(?:gift|donation|support|generosity)|generous\s+(?:gift|support))\b/i;

const REFUSAL_OR_CLARIFY_RE =
  /^\s*(?:i\s+could\s+not|i\s+cannot|i\s+can't|i\s+don't\s+have|which\s+(?:donor|funder|grant|program)|who\s+should\s+i|please\s+(?:specify|clarify|share|tell\s+me)|a\s+couple\s+of\s+quick\s+choices)\b/i;

const SUBJECT_LINE_RE = /^(?:\*\*)?subject(?:\*\*)?\s*:\s*(.+)$/im;
const TO_LINE_RE = /^(?:\*\*)?to(?:\*\*)?\s*:\s*(.+)$/im;
const HEADING_LINE_RE = /^#{1,3}\s+(.+)$/m;
const SALUTATION_RE = /^(?:dear|hi|hello|greetings)\s+([^,\n:]{1,80})[,:]/im;
const SIGNOFF_RE =
  /\b(?:sincerely|warmly|best\s+regards|kind\s+regards|with\s+gratitude|with\s+thanks|thank\s+you\s+again|respectfully|all\s+the\s+best)\b/i;

function clip(value: string, max: number): string {
  const cleaned = value.trim();
  return cleaned.length > max ? cleaned.slice(0, max).trim() : cleaned;
}

function stripMarkdownDecorators(value: string): string {
  return value
    .replace(/^\*+|\*+$/g, '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
}

function hasStructuredDraftSignal(answerText: string): boolean {
  const trimmed = answerText.trim();
  if (trimmed.length < 80 || REFUSAL_OR_CLARIFY_RE.test(trimmed)) return false;
  return (
    SUBJECT_LINE_RE.test(trimmed) ||
    TO_LINE_RE.test(trimmed) ||
    (SALUTATION_RE.test(trimmed) && SIGNOFF_RE.test(trimmed))
  );
}

/**
 * Detect whether the user prompt explicitly asks Phil to draft or revise a
 * governed email or board update. Returns null for Q&A and lookups.
 */
export function detectGovernedDraftIntent(
  question: string,
  answerText?: string,
): GovernedDraftKind | null {
  const clean = (question ?? '').trim();
  if (clean.length < 8) return null;
  if (ADVICE_OR_LOOKUP_RE.test(clean)) return null;
  if (DRAFT_VERB_RE.test(clean)) {
    if (BOARD_UPDATE_RE.test(clean)) return 'board_update';
    if (GRANT_RENEWAL_RE.test(clean)) return 'grant_renewal';
    if (DONOR_THANK_YOU_RE.test(clean)) return 'donor_thank_you';
    if (OUTREACH_EMAIL_RE.test(clean)) return 'outreach_email';
  }
  if (answerText && DRAFT_REVISION_RE.test(clean) && hasStructuredDraftSignal(answerText)) {
    const combined = `${clean}\n${answerText}`;
    if (BOARD_UPDATE_RE.test(combined) || REVISION_BOARD_HINT_RE.test(combined)) {
      return 'board_update';
    }
    if (GRANT_RENEWAL_RE.test(combined) || REVISION_RENEWAL_HINT_RE.test(combined)) {
      return 'grant_renewal';
    }
    if (DONOR_THANK_YOU_RE.test(combined) || REVISION_THANK_YOU_HINT_RE.test(combined)) {
      return 'donor_thank_you';
    }
    return 'outreach_email';
  }
  return null;
}

function extractCleanBody(rawText: string): string {
  const trimmed = rawText.trim();
  const lines = trimmed.split('\n');
  let startIdx = 0;

  // Drop a short conversational lead-in ("Here is a draft thank-you email:") when
  // followed by structured draft headers or a salutation.
  for (let i = 0; i < Math.min(lines.length, 4); i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    if (
      SUBJECT_LINE_RE.test(line) ||
      TO_LINE_RE.test(line) ||
      SALUTATION_RE.test(line) ||
      /^---+$/.test(line)
    ) {
      startIdx = /^---+$/.test(line) ? i + 1 : i;
      break;
    }
    if (i === 0 && /^(?:here(?:'s| is)|below is|i(?:'ve| have) drafted|sure,? here)/i.test(line)) {
      startIdx = i + 1;
    }
  }

  // Strip Subject:/To: header lines from the body field so they are not duplicated.
  const bodyLines: string[] = [];
  let passedHeaders = false;
  for (let i = startIdx; i < lines.length; i += 1) {
    const line = lines[i];
    const t = line.trim();
    if (!passedHeaders) {
      if (!t || /^---+$/.test(t) || SUBJECT_LINE_RE.test(t) || TO_LINE_RE.test(t)) {
        continue;
      }
      passedHeaders = true;
    }
    bodyLines.push(line);
  }

  const body = bodyLines.join('\n').trim();
  return clip(body.length > 0 ? body : trimmed, BODY_MAX_CHARS);
}

/**
 * Extract a structured subject, recipient/audience, and draft body from Phil's
 * prose reply when Phil did not invoke a staging tool. Returns null on abstain,
 * clarify, or non-draft replies.
 */
export function extractStructuredDraftFromProse(
  answerText: string,
  intent: GovernedDraftKind,
): ExtractedDraftContent | null {
  const trimmed = (answerText ?? '').trim();
  if (trimmed.length < 80) return null;
  if (REFUSAL_OR_CLARIFY_RE.test(trimmed)) return null;

  const subjectMatch = trimmed.match(SUBJECT_LINE_RE);
  const toMatch = trimmed.match(TO_LINE_RE);
  const headingMatch = trimmed.match(HEADING_LINE_RE);
  const salutationMatch = trimmed.match(SALUTATION_RE);
  const hasSignoff = SIGNOFF_RE.test(trimmed);

  // Refuse question-only clarifying replies that carry no draft structure.
  const looksLikeQuestionOnly =
    trimmed.endsWith('?') && !subjectMatch && !salutationMatch && !hasSignoff;
  if (looksLikeQuestionOnly) return null;

  const meta = DRAFT_META[intent];
  if (meta.channel === 'email') {
    const hasEmailStructure = Boolean(subjectMatch || toMatch || salutationMatch || hasSignoff);
    if (!hasEmailStructure) return null;
  }

  const rawSubject = subjectMatch?.[1] ?? headingMatch?.[1] ?? meta.defaultSubject;
  const rawRecipient = toMatch?.[1] ?? salutationMatch?.[1] ?? meta.defaultRecipient;
  const subject =
    clip(stripMarkdownDecorators(rawSubject), SUBJECT_MAX_CHARS) || meta.defaultSubject;
  const recipient =
    clip(stripMarkdownDecorators(rawRecipient), RECIPIENT_MAX_CHARS) || meta.defaultRecipient;
  const body = extractCleanBody(trimmed);
  if (body.length < 50) return null;

  return { subject, recipient, body };
}

function findFieldValue(card: PhilV3Card, keys: readonly string[]): string | null {
  if (!Array.isArray(card.fields)) return null;
  for (const field of card.fields) {
    if (!field || typeof field.key !== 'string') continue;
    const normalized = field.key.trim().toLowerCase();
    if (!keys.includes(normalized)) continue;
    if (typeof field.value === 'string' && field.value.trim().length > 0) {
      return field.value.trim();
    }
  }
  return null;
}

function hasConcreteDraftAction(existing: Record<string, unknown> | null): boolean {
  return Boolean(existing && typeof existing.kind === 'string' && existing.kind.trim().length > 0);
}

function buildNavigateAction(openTarget: string, openLabel: string): TaskActionV1 {
  return {
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex: 0,
    intent: openLabel,
    actionKind: 'navigate',
    target: openTarget,
    args: { label: openLabel },
    risk: 'read_only',
  };
}

function buildDraftActionPayload(args: {
  draftType: GovernedDraftKind;
  channel: GovernedDraftChannel;
  cardId: string;
  title: string;
  subject: string;
  recipient: string;
  body: string;
  openTarget: string;
  citationCount: number;
}): Record<string, unknown> {
  return {
    kind: 'governed_draft',
    draftType: args.draftType,
    channel: args.channel,
    status: 'staged',
    requiresApproval: true,
    autoSend: false,
    cardId: args.cardId,
    title: args.title,
    subject: clip(args.subject, SUBJECT_MAX_CHARS),
    recipient: clip(args.recipient, RECIPIENT_MAX_CHARS),
    body: clip(args.body, BODY_MAX_CHARS),
    openTarget: args.openTarget,
    citationCount: args.citationCount,
  };
}

/** Promote an emitted draft card or extract one from structured draft prose. */
export function stageGovernedDraftCard(
  input: StageGovernedDraftInput,
): StagedGovernedDraftResult | null {
  if (hasConcreteDraftAction(input.existingDraftAction)) return null;
  const validCitations = input.citations.filter(isPhilV3Citation);
  const intent = detectGovernedDraftIntent(input.question, input.answerText);

  const carried = input.carriedCards.find((c) => c.kind === 'draft');
  if (carried) {
    const fallbackMeta = intent ? DRAFT_META[intent] : DRAFT_META.outreach_email;
    const draftType: GovernedDraftKind = intent ?? 'outreach_email';
    return {
      draftAction: buildDraftActionPayload({
        draftType,
        channel: draftType === 'board_update' ? 'board_update' : 'email',
        cardId: carried.id,
        title: carried.title,
        subject: findFieldValue(carried, ['subject', 'title', 'heading']) ?? carried.title,
        recipient:
          findFieldValue(carried, ['recipient', 'to', 'audience', 'donor', 'funder']) ??
          fallbackMeta.defaultRecipient,
        body:
          findFieldValue(carried, ['body', 'draft', 'message', 'content', 'aftertext']) ??
          input.answerText,
        openTarget:
          carried.data && typeof carried.data.openTarget === 'string'
            ? carried.data.openTarget
            : fallbackMeta.openTarget,
        citationCount: validCitations.length,
      }),
      card: null,
    };
  }

  if (!intent) return null;
  const extracted = extractStructuredDraftFromProse(input.answerText, intent);
  if (!extracted) return null;

  const meta = DRAFT_META[intent];
  const fields: PhilV3CardField[] = [
    { key: 'subject', label: 'Subject', type: 'text', value: extracted.subject },
    { key: 'recipient', label: meta.recipientLabel, type: 'text', value: extracted.recipient },
    { key: 'body', label: 'Draft', type: 'textarea', value: extracted.body },
  ];
  const cardCitations: PhilV3Citation[] =
    validCitations.length > 0
      ? validCitations
      : typeof input.fallbackNonprofitId === 'string' && input.fallbackNonprofitId.trim().length > 0
        ? [{ kind: 'nonprofit', nonprofitId: input.fallbackNonprofitId.trim() }]
        : [];
  const card = boundCard({
    id: `${input.idPrefix}-governed-draft-${intent}`,
    kind: 'draft',
    title: meta.title,
    summary: meta.summary,
    fields,
    actions: [buildNavigateAction(meta.openTarget, meta.openLabel)],
    data: {
      kind: 'governed_draft',
      draftType: intent,
      channel: meta.channel,
      status: 'staged',
      requiresApproval: true,
      autoSend: false,
      openTarget: meta.openTarget,
    },
    ...(cardCitations.length > 0 ? { citations: cardCitations } : {}),
  });
  return {
    draftAction: buildDraftActionPayload({
      draftType: intent,
      channel: meta.channel,
      cardId: card.id,
      title: meta.title,
      subject: extracted.subject,
      recipient: extracted.recipient,
      body: extracted.body,
      openTarget: meta.openTarget,
      citationCount: validCitations.length,
    }),
    card,
  };
}
