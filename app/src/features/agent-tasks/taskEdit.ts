import { assistantActions } from '@api';
import { REDRAFT_RESOLUTION_NOTE, redraftPromptFor } from './agentTaskLedger';
import { proposerMarkLabel } from './taskProposer';
import { workspaceLabelForTab, type AgentTaskRecord } from './types';

/**
 * "Edit with Phil" on a pending approval whose staged values cannot be
 * corrected in place (`StagedFieldsEditor` handles the ones that can): withdraw
 * this proposal and revise it with Phil.
 *
 * A staged draft is governed: what was proposed is what Approve runs, so it is
 * never rewritten in place from the browser. Edit therefore takes the same two
 * steps as Re-draft, in the same order and for the same reason: decline the
 * proposal with this note (so the queue never holds two versions of one
 * change), then hand Phil a prompt to build the edited version, which comes
 * back through Needs your approval like any other proposal.
 *
 * The same path serves Phil's own proposals and outside agents' alike; the
 * prompt names who proposed it when that is known.
 */

export const EDIT_RESOLUTION_NOTE =
  'Withdrawn from the Tasks surface to be edited with Phil. The edited version comes back for approval.';

export function editPromptFor(record: AgentTaskRecord, viewerUserId: string | null): string {
  const where = workspaceLabelForTab(record.workspaceTabId);
  const who = record.proposer
    ? `${proposerMarkLabel(record.proposer, viewerUserId)}.`
    : 'Phil proposed it.';
  const what = record.description ? ` What was proposed: ${record.description}` : '';
  return (
    `I want to edit a proposed ${where} change before it runs: ${record.title}. ${who}${what} ` +
    'Ask me what to change, then stage the edited version for my approval. ' +
    'The original has been withdrawn, so do not run it.'
  );
}

export type ReviseMode = 'edit' | 'redraft';

const REVISE_FAILED: Record<ReviseMode, string> = {
  edit: 'Could not withdraw that proposal to edit it. It may already be resolved.',
  redraft: 'Could not retire that draft. It may already be resolved.',
};

/**
 * Withdraw the proposal, then hand Phil the prompt to build the next version,
 * in that order: the queue clears whether or not the person follows through.
 * Used by Edit when a proposal has no staged values to correct in place, and
 * by Re-draft. Resolves to the line to show the person; never throws.
 */
export async function withdrawAndAskPhil(
  record: AgentTaskRecord,
  mode: ReviseMode,
  viewerUserId: string | null,
): Promise<string> {
  try {
    const result = await assistantActions.rejectWorkItem(record.sourceRowId, {
      note: mode === 'edit' ? EDIT_RESOLUTION_NOTE : REDRAFT_RESOLUTION_NOTE,
      expectedEntityVersion: record.entityVersion,
    });
    const failed =
      result && typeof result === 'object' && 'error' in result && Boolean(result.error);
    if (failed) return REVISE_FAILED[mode];
    const prompt = mode === 'edit' ? editPromptFor(record, viewerUserId) : redraftPromptFor(record);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('open-phil', { detail: { prompt } }));
    }
    return mode === 'edit'
      ? `Withdrew "${record.title}". Phil will help you edit it.`
      : `Asked Phil to draft "${record.title}" again.`;
  } catch {
    return REVISE_FAILED[mode];
  }
}
