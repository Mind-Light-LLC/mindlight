/**
 * Client caller for the `phil` action `workspace-agency-approve` (thread 8,
 * "set up a workspace for our food pantry", behind `phil.workspace_preview`).
 *
 * This is the existing staged-action approval for a governed workspace draft.
 * Create sends the person's reviewed preview as `editedDraft`; Not now sends
 * `decision: 'reject'`. The server re-checks the session, membership, approver
 * authority, the org flag and who may press Create, then creates the page and
 * its ready cards in one commit. Nothing exists before that call.
 *
 * The committed shape mirrors `commitPreviewPage` in
 * `supabase/functions/phil/lib/workspaceAgencyPageCommit.ts` on purpose: there
 * is no cross-runtime import between `src/` and `supabase/functions/`. Keep them
 * in step. An unreadable answer fails closed (never a false "created").
 *
 * No `any`. No em dashes.
 */

import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';
import { PHIL_SUPABASE_FUNCTION } from './intelligence/philSupabaseFunctionNames';

export interface WorkspaceAgencyDecisionParams {
  nonprofitId: string;
  /** The `phil_work_items` row the server bridged for the staged draft. */
  workItemId: string;
  /** The person's reviewed fields, merged over the staged draft on the server. */
  editedDraft?: Record<string, unknown> | null;
  /** Recorded on the work item as the resolution note. */
  resolutionNote?: string | null;
}

/** What one approval created, read from the server's `committed` object. */
export interface WorkspacePageCommitted {
  pageId: string;
  title: string;
  workspaceTab: string;
  /** True when a page with the same title already existed and was reused. */
  alreadyExists: boolean;
  placedCardKeys: string[];
  viewInstallIds: string[];
  /** Card titles the server could not create ("Can't show yet"). */
  cannotShow: string[];
  /**
   * A long build's background task plan (T33), present only when the org also has
   * `agent_tasks` on. It starts nothing: the person presses Start on the task card.
   */
  handoff?: WorkspaceBuildHandoffPlan;
}

/** The server's `handoff`: the steps, estimate and limits a Start would carry. */
export interface WorkspaceBuildHandoffPlan {
  title: string;
  taskKind: string;
  steps: string[];
  estimatedMinutes: number;
  instructions: string;
  allowedActions: string[];
  /** View card titles the click left for the task. */
  handedOffCards: string[];
}

export type WorkspaceAgencyOutcome =
  | { ok: true; status: 'executed'; workItemId: string; committed: WorkspacePageCommitted }
  | { ok: true; status: 'rejected'; workItemId: string }
  | { ok: false; reason: string; message: string };

const UNREADABLE = 'Phil returned an unexpected response.';

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

const asRecord = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const textList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(text).filter((s) => s.length > 0) : [];

/** The exact `api.invoke` body; optional fields only when set. */
export function buildWorkspaceAgencyDecisionArgs(
  params: WorkspaceAgencyDecisionParams,
  decision: 'approve' | 'reject',
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    action: 'workspace-agency-approve',
    nonprofitId: params.nonprofitId,
    workItemId: params.workItemId,
    decision,
  };
  if (decision === 'approve' && params.editedDraft) body.editedDraft = params.editedDraft;
  const note = text(params.resolutionNote);
  if (note) body.resolutionNote = note;
  return body;
}

/** Reads a handoff plan. Null unless it has a title, a kind, two steps and instructions. */
export function readWorkspaceBuildHandoff(raw: unknown): WorkspaceBuildHandoffPlan | null {
  const h = asRecord(raw);
  if (!h) return null;
  const title = text(h.title);
  const taskKind = text(h.taskKind);
  const steps = textList(h.steps);
  const instructions = text(h.instructions);
  const minutes = typeof h.estimatedMinutes === 'number' ? Math.round(h.estimatedMinutes) : 0;
  if (!title || !taskKind || steps.length < 2 || !instructions) return null;
  return {
    title,
    taskKind,
    steps,
    estimatedMinutes: minutes >= 1 ? minutes : 1,
    instructions,
    allowedActions: textList(h.allowedActions),
    handedOffCards: textList(h.handedOffCards),
  };
}

/** Reads a page commit. Null unless it names the page it made. */
export function readWorkspacePageCommitted(raw: unknown): WorkspacePageCommitted | null {
  const c = asRecord(raw);
  if (!c || text(c.kind) !== 'workspace_page') return null;
  const pageId = text(c.pageId);
  const title = text(c.title);
  if (!pageId || !title) return null;
  const handoff = readWorkspaceBuildHandoff(c.handoff);
  return {
    ...(handoff ? { handoff } : {}),
    pageId,
    title,
    workspaceTab: text(c.workspaceTab) || 'programs',
    alreadyExists: c.alreadyExists === true,
    placedCardKeys: textList(c.placedCardKeys),
    viewInstallIds: textList(c.viewInstallIds),
    cannotShow: textList(c.cannotShow),
  };
}

/** Reads a `workspace-agency-approve` answer. Created only with a readable page. */
export function readWorkspaceAgencyResult(data: unknown): WorkspaceAgencyOutcome {
  const d = asRecord(data);
  if (!d || d.ok !== true) {
    const message = text(d?.message) || text(d?.error) || UNREADABLE;
    return { ok: false, reason: 'not_committed', message };
  }
  const workItemId = text(d.workItemId);
  if (d.status === 'rejected') return { ok: true, status: 'rejected', workItemId };
  const committed = d.status === 'executed' ? readWorkspacePageCommitted(d.committed) : null;
  if (!committed) return { ok: false, reason: 'unreadable', message: UNREADABLE };
  return { ok: true, status: 'executed', workItemId, committed };
}

async function decide(
  params: WorkspaceAgencyDecisionParams,
  decision: 'approve' | 'reject',
): Promise<WorkspaceAgencyOutcome> {
  try {
    const res: ApiResponse = await api.invoke(
      PHIL_SUPABASE_FUNCTION,
      buildWorkspaceAgencyDecisionArgs(params, decision),
    );
    if (res.error) {
      // The server's own words when it refused (who may create, flag off, role).
      const message = res.error.message?.trim() || 'Phil could not finish this. Try again.';
      return { ok: false, reason: 'refused', message };
    }
    return readWorkspaceAgencyResult(res.data);
  } catch {
    return {
      ok: false,
      reason: 'transport_error',
      message: 'Could not reach Phil. Check your rail before you press Create again.',
    };
  }
}

/** Create: approve the staged workspace draft with the reviewed preview. Never throws. */
export function approveWorkspaceAgencyItem(
  params: WorkspaceAgencyDecisionParams,
): Promise<WorkspaceAgencyOutcome> {
  return decide(params, 'approve');
}

/** Not now: reject the staged draft. Nothing was created, so nothing is undone. Never throws. */
export function rejectWorkspaceAgencyItem(
  params: WorkspaceAgencyDecisionParams,
): Promise<WorkspaceAgencyOutcome> {
  return decide(params, 'reject');
}

export const workspaceAgencyApi = {
  approve: approveWorkspaceAgencyItem,
  reject: rejectWorkspaceAgencyItem,
};
