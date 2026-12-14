/**
 * The open-record anchor directive: what is open, and which tools target it.
 *
 * Ingress resolves the record a person is working with into `ctx.extra`
 * (`opportunityId` from the grant writing surface, `transactionId` from a
 * transaction row, `programId` from a program workspace, `pageEntityId` from any
 * hosting window). The specialist skills read those anchors themselves, so a
 * turn ROUTED to `grant_draft` drafts against the open application without being
 * told. Under tool-first routing the same request lands in `assist`, which holds
 * the specialist as a TOOL: the tool inherits the same `ctx`, but the model was
 * never shown the anchor, so on 2026-09-14 it listed the org's applications and
 * asked which one was meant (the state eval's `grant_draft_grounded` red).
 *
 * This module writes the sentence the model needs: the record that is open, and
 * that the specialist tools target it, so the right move is to call them rather
 * than ask. `programId` and `pageEntityId` already have their own directives in
 * workspaceAtlas.ts (read scope and deixis); this one names the two anchors that
 * had none and, when a grant opportunity is open, says which specialists target
 * it. Empty for a turn with no anchor, so every other prompt is byte-identical.
 * Pure, no I/O, no em dashes.
 */

import { isAblated } from '../ablation.ts';

export type MessagingChannelId = 'imessage' | 'sms' | 'whatsapp';

/** The anchors ingress may resolve onto `ctx.extra`, as the loop reads them. */
export interface TurnAnchors {
  opportunityId?: string | null;
  transactionId?: string | null;
  programId?: string | null;
  pageEntityId?: string | null;
  grantApplicationId?: string | null;
  grantId?: string | null;
  donationId?: string | null;
  eventId?: string | null;
  campaignId?: string | null;
  messagingChannel?: MessagingChannelId;
}

/** Cap on an id echoed into the prompt (a uuid is 36; a slug is shorter). */
const ID_MAX = 80;

/** A usable anchor id: a non-blank string with no whitespace, bounded. */
function anchorId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > ID_MAX || /\s/.test(trimmed)) return null;
  return trimmed;
}

function readMessagingChannel(value: unknown): MessagingChannelId | null {
  if (value === 'imessage' || value === 'sms' || value === 'whatsapp') return value;
  return null;
}

/** Read the core four anchors (plus any present channel replyTo anchors) out of `ctx.extra`. */
export function readTurnAnchors(extra: Record<string, unknown> | undefined): TurnAnchors {
  if (!extra) return {};
  const grantApplicationId = anchorId(extra.grantApplicationId);
  const grantId = anchorId(extra.grantId);
  const donationId = anchorId(extra.donationId);
  const eventId = anchorId(extra.eventId);
  const campaignId = anchorId(extra.campaignId);
  const messagingChannel = readMessagingChannel(extra.messagingChannel);
  return {
    opportunityId: anchorId(extra.opportunityId),
    transactionId: anchorId(extra.transactionId),
    programId: anchorId(extra.programId),
    pageEntityId: anchorId(extra.pageEntityId),
    ...(grantApplicationId ? { grantApplicationId } : {}),
    ...(grantId ? { grantId } : {}),
    ...(donationId ? { donationId } : {}),
    ...(eventId ? { eventId } : {}),
    ...(campaignId ? { campaignId } : {}),
    ...(messagingChannel ? { messagingChannel } : {}),
  };
}

/** True when a grant opportunity anchors the turn (the specialists target it). */
export function hasOpportunityAnchor(anchors: TurnAnchors | undefined): boolean {
  return Boolean(anchors && anchorId(anchors.opportunityId));
}

/**
 * The directive appended to the aware system prompt. One paragraph per anchor
 * that is present; empty when none is.
 */
export function buildOpenRecordDirective(anchors: TurnAnchors | undefined): string {
  // Ablated (eval only, ablation.ts): no directive, the prompt is as if unanchored.
  if (!anchors || isAblated('anchor_directive')) return '';
  const parts: string[] = [];
  const opportunity = anchorId(anchors.opportunityId);
  if (opportunity) {
    parts.push(
      `A grant opportunity is open in this conversation (opportunityId: ${opportunity}), ` +
        'with its application in this workspace. When the user asks to draft, write, ' +
        'revise or review application content, a statement of need, a narrative section, ' +
        'or a letter of inquiry, they mean THIS opportunity. The specialist tools ' +
        'draft_grant_application, review_grant_application and draft_loi already target it: ' +
        'call the matching one directly with the sections or focus the user named. Do not ' +
        'ask which application or funder is meant, and do not list the other applications ' +
        'first. If the specialist reports it could not find the opportunity, say that plainly.',
    );
  }
  const transaction = anchorId(anchors.transactionId);
  if (transaction) {
    parts.push(
      `A financial transaction is open in this conversation (transactionId: ${transaction}). ` +
        'When the user says "this transaction", "this expense", "this charge" or asks to ' +
        'categorize, code, match or explain it without naming another, they mean this row: ' +
        'fetch it with list_recent_transactions or the matching read tool, match it by that id, ' +
        'cite it as [financial:<id>], and pass that id to any staged categorize or match ' +
        'action. Do not ask which transaction is meant.',
    );
  }
  const grantApp = anchorId(anchors.grantApplicationId);
  if (grantApp && !opportunity) {
    parts.push(
      `A grant application is anchored from the user's replied-to message (grantApplicationId: ${grantApp}). ` +
        'When the user refers to "this grant", "that application", or asks to draft, revise, review, or update it, ' +
        'read or stage against this application id directly without asking which application they mean.',
    );
  }
  const grant = anchorId(anchors.grantId);
  if (grant && !opportunity && !grantApp) {
    parts.push(
      `An awarded or tracked grant is anchored from the user's replied-to message (grantId: ${grant}). ` +
        'When the user refers to "this grant" or "that award", target this grantId directly.',
    );
  }
  const donation = anchorId(anchors.donationId);
  if (donation) {
    parts.push(
      `A donation record is anchored from the user's replied-to message (donationId: ${donation}). ` +
        'When the user says "this gift", "that donation", "her last gift", or asks to stage a thank-you or stewardship note, ' +
        'target this donationId directly without asking which gift is meant.',
    );
  }
  const event = anchorId(anchors.eventId);
  if (event) {
    parts.push(
      `An event record is anchored from the user's replied-to message (eventId: ${event}). ` +
        'When the user says "this event" or "that event", target this eventId directly.',
    );
  }
  const campaign = anchorId(anchors.campaignId);
  if (campaign) {
    parts.push(
      `A fundraising campaign is anchored from the user's replied-to message (campaignId: ${campaign}). ` +
        'When the user says "this campaign" or "that campaign", target this campaignId directly.',
    );
  }
  return parts.join('\n\n');
}

/**
 * Append the open-record directive to a system prompt; unchanged when no anchor
 * is present. Mirrors `withPageContextDirective`.
 */
export function withOpenRecordDirective(system: string, anchors: TurnAnchors | undefined): string {
  const directive = buildOpenRecordDirective(anchors);
  return directive.length > 0 ? `${system}\n\n${directive}` : system;
}
