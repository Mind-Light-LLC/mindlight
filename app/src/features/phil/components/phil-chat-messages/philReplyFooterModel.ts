import { autonomyRequiresApproval, type PhilAutonomyLevel } from '@api';
import { rawTaskActionsNeedExecuteFlag } from '../../lam/catalog/autoSafeAllowlist';
import { PHIL_SURFACE_WRITES } from '../../runtime/philManifest.generated';
import { tierForWrite } from '../../runtime/philReversibilityTiers';
import { hasPhilInlineCard } from '../../runtime/resolvePhilInlineCard';
import {
  mapPhilCitationsToSourceCitations,
  type PhilSourceCitation,
} from '../../runtime/assistant-session/mapEnvelopeHelpers';
import { philBlockCitations, type PhilRenderableMessage } from './philAssistantMessageRenderTypes';

/**
 * The reply footer (thread 1, `phil.reply_footer`): under a settled reply, the
 * records the answer used and one chip saying what Phil may do here.
 *
 * Pure. Reads only fields already on the message, so it changes no contract.
 * The permission words are the existing autonomy levels a card already shows
 * (Suggest, Approve, Auto, Human-only). These are product facts, not model
 * facts: nothing here is sized to token cost and no prompt text changes.
 *
 * Honesty rule: "Auto" needs a write that actually ran on this turn (a LAM step
 * receipt) AND an autonomy level that lets that action run without a person.
 * A write that ran but needed approval was approved by a person, so it reads
 * "Approve". Any unreadable state falls toward the more careful word.
 */

export type PhilReplyPermission = 'suggest' | 'approve' | 'auto' | 'human_only';

export const PHIL_REPLY_PERMISSION_COPY: Record<
  PhilReplyPermission,
  { label: string; sentence: string }
> = {
  suggest: { label: 'Suggest', sentence: 'Phil only suggests here. Nothing changes.' },
  approve: {
    label: 'Approve',
    sentence: 'Phil drafts it. Nothing changes until a person approves it.',
  },
  auto: {
    label: 'Auto',
    sentence: "Phil did this on its own, as your workspace's autonomy setting allows.",
  },
  human_only: {
    label: 'Human-only',
    sentence: 'Phil cannot do this. A person does it in the product.',
  },
};

export interface PhilReplyFooterModel {
  sources: PhilSourceCitation[];
  permission: PhilReplyPermission;
}

type SurfaceWrite = { readonly level: string; readonly surface: string };
const SURFACE_WRITES: Readonly<Record<string, SurfaceWrite>> = PHIL_SURFACE_WRITES;

/** Step kinds that change a record when they run. Navigation and reads do not. */
const WRITE_STEP_KINDS = new Set(['assistant_action', 'form_patch']);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/** The records the reply used: envelope citations, else the blocks' own citations. */
export function replyFooterSources(msg: PhilRenderableMessage): PhilSourceCitation[] {
  if (Array.isArray(msg.sourceCitations) && msg.sourceCitations.length > 0) {
    return msg.sourceCitations;
  }
  const blocks = Array.isArray(msg.blocks) ? msg.blocks : [];
  return mapPhilCitationsToSourceCitations(blocks.flatMap((block) => philBlockCitations(block)));
}

/** `assistant_action` targets in an untyped task-action list. */
function actionTargets(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    const row = asRecord(entry);
    if (!row || row.actionKind !== 'assistant_action') return [];
    const target = nonEmptyString(row.target);
    return target ? [target] : [];
  });
}

function cardActionLists(msg: PhilRenderableMessage): unknown[][] {
  if (!Array.isArray(msg.cards)) return [];
  return msg.cards.flatMap((card) => {
    const actions = asRecord(card)?.actions;
    return Array.isArray(actions) && actions.length > 0 ? [actions] : [];
  });
}

/** Every action name the reply staged or named, for the Human-only check. */
export function stagedActionNames(msg: PhilRenderableMessage): string[] {
  const draft = asRecord(msg.draftAction);
  const names = [nonEmptyString(draft?.action), nonEmptyString(draft?.kind)].filter(
    (name): name is string => name !== null,
  );
  names.push(...actionTargets(msg.taskActions));
  for (const actions of cardActionLists(msg)) names.push(...actionTargets(actions));
  return names;
}

/** True when something on this reply waits for a person's yes. */
export function hasStagedAction(msg: PhilRenderableMessage): boolean {
  if (hasPhilInlineCard(msg) || msg.draftAction || msg.approvalPacket) return true;
  const taskActions = Array.isArray(msg.taskActions) ? msg.taskActions : [];
  if (msg.lamExecution == null && rawTaskActionsNeedExecuteFlag(taskActions)) return true;
  return cardActionLists(msg).some((actions) => rawTaskActionsNeedExecuteFlag(actions));
}

/** Names of the writes that actually ran on this turn, from the LAM step receipt. */
export function executedWriteNames(msg: PhilRenderableMessage): string[] {
  const receipt = asRecord(msg.lamExecution);
  if (!receipt || receipt.dryRun === true || !Array.isArray(receipt.steps)) return [];
  return receipt.steps.flatMap((step) => {
    const row = asRecord(step);
    if (!row || row.status !== 'ok' || !WRITE_STEP_KINDS.has(String(row.actionKind))) return [];
    const target = nonEmptyString(row.target);
    return target ? [target] : [];
  });
}

/** True when the manifest says Phil never does this action (surface level `none`). */
export function isHumanOnlyAction(name: string): boolean {
  const write = SURFACE_WRITES[name];
  return write !== undefined && tierForWrite(name, write.level, write.surface) === 'never';
}

/** The one permission word for this reply. */
export function derivePhilReplyPermission(
  msg: PhilRenderableMessage,
  level: PhilAutonomyLevel,
): PhilReplyPermission {
  if (stagedActionNames(msg).some(isHumanOnlyAction)) return 'human_only';
  const ran = executedWriteNames(msg);
  if (ran.length > 0) {
    return ran.every((name) => !autonomyRequiresApproval(name, level)) ? 'auto' : 'approve';
  }
  return hasStagedAction(msg) ? 'approve' : 'suggest';
}

/** True when the Auto check needs the workspace autonomy level at all. */
export function replyFooterNeedsAutonomy(msg: PhilRenderableMessage): boolean {
  return executedWriteNames(msg).length > 0;
}

/**
 * The footer for one settled reply, or `null` to render nothing. Shown only when
 * the reply used sources or staged (or ran) an action, so a plain chat reply
 * stays as quiet as it is today.
 */
export function buildPhilReplyFooter(
  msg: PhilRenderableMessage,
  level: PhilAutonomyLevel,
): PhilReplyFooterModel | null {
  if (msg.role !== 'assistant') return null;
  const sources = replyFooterSources(msg);
  const permission = derivePhilReplyPermission(msg, level);
  if (sources.length === 0 && permission === 'suggest') return null;
  return { sources, permission };
}
