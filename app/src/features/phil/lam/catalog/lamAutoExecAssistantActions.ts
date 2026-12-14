/**
 * Assistant action names the Tier C runner may invoke from model steps (read-only only).
 * Writes stay on draftAction / approval paths — never auto-run here.
 * @see docs/engineering/PHIL_LAM_CONTRACT.md
 */
export const LAM_AUTO_EXEC_ASSISTANT_ACTIONS = new Set(['team-list']);

export function isLamAutoExecAssistantAction(name: string): boolean {
  return LAM_AUTO_EXEC_ASSISTANT_ACTIONS.has(name.trim());
}
