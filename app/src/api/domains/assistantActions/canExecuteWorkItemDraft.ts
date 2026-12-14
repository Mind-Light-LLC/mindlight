import { resolveWorkItemDraftExecution } from './resolveWorkItemDraftExecution';
import { ACTION_HANDLERS } from './actionHandlersRegistry';
import { isServerRunDraft } from './serverRunWorkItem';

/**
 * Whether a pending work item's stored draft would actually run if approved.
 *
 * The read-side twin of `assistantActions.executeWorkItem`, and deliberately
 * built from the same two pieces that path uses: `resolveWorkItemDraftExecution`
 * to read the draft, and `ACTION_HANDLERS` to say whether the resolved name is
 * something we can run. Re-deriving either here would recreate the defect this
 * answers, where the surface offering the button and the code behind it had
 * stopped agreeing about what "executable" means.
 *
 * The concrete failure it lets a surface avoid: every work item bridged from
 * chat between 2026-07-25 and 2026-07-29 was written with a verbatim task-action
 * shape rather than the canonical `{ actionName, payload, nonprofitId }`, so
 * Approve on those rows has always answered "this draft action no longer has an
 * execution handler". A button that cannot succeed is worse than no button.
 *
 * Fails CLOSED: anything unreadable is reported unexecutable, because a false
 * yes costs the user a click and a dead end, while a false no costs a re-draft
 * they can always ask for anyway.
 */
export function canExecuteWorkItemDraft(workItem: {
  id?: string | null;
  draft_action?: unknown;
  nonprofit_id?: string | null;
}): boolean {
  if (!workItem || typeof workItem !== 'object') return false;
  // The server runs it once approved; there is no browser handler to look up.
  if (isServerRunDraft(workItem.draft_action)) return true;
  const resolved = resolveWorkItemDraftExecution(
    typeof workItem.id === 'string' ? workItem.id : '',
    {
      draft_action: workItem.draft_action,
      nonprofit_id: typeof workItem.nonprofit_id === 'string' ? workItem.nonprofit_id : undefined,
    },
  );
  if (!resolved) return false;
  return typeof ACTION_HANDLERS[resolved.actionName] === 'function';
}
