/**
 * Phil flag_draft card assembly (Edge / Deno runtime).
 *
 * Thin adapter over the shared card builder (mirrors stewardshipDraft.card.ts):
 * the four fields in the reporter's words, the one governed action labelled
 * "Approve & flag it", the "Reject" label, and the receipt card that replaces
 * it once the row exists. The pre-filled line reads as a claim to
 * `cardAssertsFactualClaim`, so the card carries the `user` citation to the
 * reporter's own turn: the provenance IS the person. Reject is a dismiss, not
 * an action: it calls nothing, so it rides as `data.secondaryLabel` rather than
 * a `TaskActionV1`. Pure assembly; `buildCards` validates, bounds and cites.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Card, PhilV3CardField } from '../envelope.ts';
import { buildCards, type CardProposal } from '../cardBuilder.ts';
import type { ResolveCitation } from '../validator.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../../lam/taskActionVersion.ts';
import {
  FLAG_APPROVE_LABEL,
  FLAG_DRAFT_KIND,
  FLAG_RECEIPT_TEXT,
  FLAG_REJECT_LABEL,
  FLAG_SEVERITIES,
  FLAG_SEVERITY_LABELS,
  flagShortId,
  type FlagDraftWritePayload,
  type FlagEvidence,
} from './flagDraft.io.ts';

/** The card title. Names the act, not the skill. */
export const FLAG_CARD_TITLE = 'Flag it';
/** The assistant-action name the approve step targets; the client half registers its handler. */
export const FLAG_APPROVE_TARGET = 'flag-create';
/** The four field keys, in card order. Pinned by the test. */
export const FLAG_CARD_FIELD_KEYS = ['line', 'severity', 'evidence', 'credit_opt_in'] as const;

/** The evidence as one readable line for the read-only field, or an honest "none". Pure. */
export function renderFlagEvidence(evidence: FlagEvidence): string {
  const parts: string[] = [];
  if (evidence.page) parts.push(`Page ${evidence.page}`);
  if (evidence.route) parts.push(`Route ${evidence.route}`);
  if (evidence.release) parts.push(`Release ${evidence.release}`);
  const reference = evidence.correlation_id ?? evidence.sentry_event_id ?? evidence.conversation_id;
  if (reference) parts.push(`Reference ${reference}`);
  return parts.length > 0 ? parts.join(', ') : 'Nothing attached from this conversation yet';
}

/** The one governed step: approve. `commits_on_approve` by declaration. */
function approveAction(): TaskActionV1 {
  return {
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex: 0,
    intent: FLAG_APPROVE_LABEL,
    actionKind: 'assistant_action',
    target: FLAG_APPROVE_TARGET,
    args: { label: FLAG_APPROVE_LABEL, kind: FLAG_DRAFT_KIND },
    risk: 'commits_on_approve',
  };
}

/** The four fields, pre-filled from the draft so the reporter edits, not retypes. */
function flagFields(payload: FlagDraftWritePayload): PhilV3CardField[] {
  return [
    { key: 'line', label: 'What happened', type: 'textarea', value: payload.line, required: true },
    {
      key: 'severity',
      label: 'How bad is it',
      type: 'select',
      value: FLAG_SEVERITY_LABELS[payload.severity],
      options: FLAG_SEVERITIES.map((code) => FLAG_SEVERITY_LABELS[code]),
      required: true,
    },
    {
      key: 'evidence',
      label: 'Attached for you',
      type: 'text',
      value: renderFlagEvidence(payload.evidence),
    },
    {
      key: 'credit_opt_in',
      label: 'Name me on the changelog',
      type: 'checkbox',
      value: payload.creditOptIn,
    },
  ];
}

/** Assemble the raw staged-card proposal. Pure; `buildCards` validates and cites. */
export function buildFlagDraftCard(args: {
  payload: FlagDraftWritePayload;
  citation: PhilV3Citation;
}): CardProposal {
  return {
    kind: FLAG_DRAFT_KIND,
    title: FLAG_CARD_TITLE,
    fields: flagFields(args.payload),
    actions: [approveAction()],
    data: {
      kind: FLAG_DRAFT_KIND,
      stage: 'staged',
      severity: args.payload.severity,
      evidence: { ...args.payload.evidence },
      primaryLabel: FLAG_APPROVE_LABEL,
      secondaryLabel: FLAG_REJECT_LABEL,
    },
    citations: [args.citation],
  };
}

/**
 * The receipt that replaces the staged card once the row exists. Carries the
 * same citation (it restates the reporter's flag); no action is left. Pure.
 */
export function buildFlagReceiptCard(args: {
  reportId: string;
  citations: readonly PhilV3Citation[];
}): CardProposal {
  return {
    kind: FLAG_DRAFT_KIND,
    title: FLAG_CARD_TITLE,
    summary: `${FLAG_RECEIPT_TEXT} Flag ${flagShortId(args.reportId)}.`,
    data: {
      kind: FLAG_DRAFT_KIND,
      stage: 'received',
      reportId: args.reportId,
      receipt: FLAG_RECEIPT_TEXT,
    },
    citations: [...args.citations],
  };
}

/** Validate + live cite-or-strip the staged card. `[]` when dropped. Never writes. */
export function emitFlagDraftCards(args: {
  payload: FlagDraftWritePayload;
  citation: PhilV3Citation;
  idPrefix: string;
  resolveCitation: ResolveCitation;
}): Promise<PhilV3Card[]> {
  return buildCards([buildFlagDraftCard(args)], {
    idPrefix: args.idPrefix,
    resolveCitation: args.resolveCitation,
  });
}

/** Validate + live cite-or-strip the receipt card. `[]` when dropped. Never writes. */
export function emitFlagReceiptCards(args: {
  reportId: string;
  citations: readonly PhilV3Citation[];
  idPrefix: string;
  resolveCitation: ResolveCitation;
}): Promise<PhilV3Card[]> {
  return buildCards([buildFlagReceiptCard(args)], {
    idPrefix: args.idPrefix,
    resolveCitation: args.resolveCitation,
  });
}
