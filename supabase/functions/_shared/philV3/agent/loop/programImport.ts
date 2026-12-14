/**
 * Program-import finalization step for `runAwareTurn`.
 *
 * When a nonprofit asks Phil to find the programs it already operates and
 * stage them in the workspace, backfills cited `program-create` and per-program
 * `grant-save-to-workspace` stages if the model stopped short.
 *
 * No `any`. No em dashes.
 */

import { hasActionsLeft, hasReadsLeft, spendAction, spendRead } from '../budget.ts';
import { applyProgramImportTurn, detectProgramImportIntent } from '../programImportStage.ts';
import { recordStagedWorkItem } from '../workItemBridge.ts';
import type { AwareTurnInput, AwareTurnState } from './turnState.ts';

export async function finishProgramImportTurn(
  args: AwareTurnInput,
  turn: AwareTurnState,
  draftText: string,
): Promise<string> {
  if (!detectProgramImportIntent(args.message)) return draftText;
  const stagedNames = new Set<string>();
  for (const action of turn.stagedActions) {
    if (action.target !== 'program-create') continue;
    const name = action.args.name;
    if (typeof name === 'string' && name.trim()) stagedNames.add(name.trim().toLowerCase());
  }
  const applied = await applyProgramImportTurn({
    message: args.message,
    draftText,
    orgName: args.baseline.snapshot.organization?.name ?? '',
    retrieved: turn.retrieved,
    stagedNames,
    actionSlots: turn.budget.actionsLeft,
    readTools: args.readTools,
    readContext: args.readContext,
    canRead: () =>
      hasReadsLeft(turn.budget) &&
      (turn.wallClockDeadlineMs === undefined || Date.now() < turn.wallClockDeadlineMs),
    onRead: () => {
      turn.budget = spendRead(turn.budget);
    },
  });
  for (const item of applied.stages) {
    if (!hasActionsLeft(turn.budget)) break;
    const tool = turn.actionTools.find(
      (entry) => entry.tool.name === item.capability || entry.capabilityName === item.capability,
    );
    if (!tool) continue;
    const staged = await tool.stage(item.args, args.readContext);
    if (staged.ok && staged.action) {
      turn.stagedActions.push(staged.action);
      if (args.recordWorkItems !== false) {
        await recordStagedWorkItem(staged.action, {
          capabilityContext: args.readContext.capabilityContext,
          userMessage: args.message,
          observedClock: turn.observedClock,
        });
      }
    }
    turn.budget = spendAction(turn.budget);
  }
  return applied.text;
}
