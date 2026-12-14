/**
 * Canonical resolver for inline action cards carried by an assistant PhilMessage.
 *
 * Single source of truth for mount gating (`hasPhilInlineCard`) and card-host
 * inspection (`resolvePhilInlineCards`). Pure and fail-closed: non-assistant
 * messages or malformed draft payloads resolve to an empty list. No `any`.
 */

import type { PhilMessage } from '../types';
import {
  parseStagedBoardPackage,
  parseStagedCommitAction,
  parseStagedConnectorStack,
  parseStagedVaultLogin,
  type StagedBoardPackageAction,
  type StagedCommitAction,
  type StagedConnectorStackAction,
  type StagedVaultLoginAction,
} from './stagedCommitAction';
import { parseStagedProgramChecklist, type StagedProgramDraftItem } from './stagedProgramChecklist';

export type StagedProgramChecklistItem = StagedProgramDraftItem;

/** Discriminated descriptor for every inline card an assistant message can carry. */
export type PhilInlineCardDescriptor =
  | { kind: 'connector_stack'; action: StagedConnectorStackAction }
  | { kind: 'vault_login'; action: StagedVaultLoginAction }
  | { kind: 'board_package'; action: StagedBoardPackageAction }
  | { kind: 'program_checklist'; items: StagedProgramChecklistItem[] }
  | { kind: 'staged_commit'; action: StagedCommitAction }
  | { kind: 'intake_form' }
  | { kind: 'work_builder' };

/**
 * Resolve every inline card descriptor carried by a `PhilMessage`.
 *
 * Mirrors the exact set of cards rendered by `PhilMessageStructuredActions` so
 * a message can never drop a card due to a divergent mount check.
 */
export function resolvePhilInlineCards(msg: PhilMessage): readonly PhilInlineCardDescriptor[] {
  if (msg.role !== 'assistant') return [];

  const cards: PhilInlineCardDescriptor[] = [];

  if (msg.workBuilder) {
    cards.push({ kind: 'work_builder' });
  } else if (msg.intakeForm) {
    cards.push({ kind: 'intake_form' });
  }

  const stagedCommit = parseStagedCommitAction(msg.draftAction);
  const programChecklist = parseStagedProgramChecklist(msg.draftAction, msg.taskActions);

  if (programChecklist.length >= 2 || (programChecklist.length === 1 && stagedCommit === null)) {
    cards.push({ kind: 'program_checklist', items: programChecklist });
  }

  if (
    stagedCommit !== null &&
    !(stagedCommit.kind === 'program_intake' && programChecklist.length >= 2)
  ) {
    cards.push({ kind: 'staged_commit', action: stagedCommit });
  }

  const stagedBoardPackage = parseStagedBoardPackage(msg.draftAction);
  if (stagedBoardPackage !== null) {
    cards.push({ kind: 'board_package', action: stagedBoardPackage });
  }

  const stagedConnectorStack = parseStagedConnectorStack(msg.draftAction);
  if (stagedConnectorStack !== null) {
    cards.push({ kind: 'connector_stack', action: stagedConnectorStack });
  } else {
    const stagedVaultLogin = parseStagedVaultLogin(msg.draftAction, msg.content);
    if (stagedVaultLogin !== null) {
      cards.push({ kind: 'vault_login', action: stagedVaultLogin });
    }
  }

  return cards;
}

/** Convenience helper returning the primary inline card descriptor, or null when none exist. */
export function resolvePhilInlineCard(msg: PhilMessage): PhilInlineCardDescriptor | null {
  return resolvePhilInlineCards(msg)[0] ?? null;
}

/** True when an assistant message carries at least one mountable inline card. */
export function hasPhilInlineCard(msg: PhilMessage): boolean {
  return msg.role === 'assistant' && resolvePhilInlineCards(msg).length > 0;
}
