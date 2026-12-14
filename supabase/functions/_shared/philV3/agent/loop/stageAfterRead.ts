import { detectProgramImportIntent } from '../programImportStage.ts';
import type { RecordConsulted } from '../recordsConsulted.ts';
import type { AgentActionTool } from '../types.ts';

/**
 * The staging tool a direct command left uncalled after resolving its record, or null:
 * a grant-outcome command ("record that grant as declined") that read
 * `list_grant_applications`, or an expense-coding command that read
 * `list_recent_transactions`, and then stopped without calling the offered
 * `grant_outcome` / `expense_categorize` tool. Pure; never throws.
 */
export function unstagedTargetAfterRead(
  message: string,
  recordsConsulted: readonly RecordConsulted[],
  actionTools: readonly AgentActionTool[],
): 'grant_outcome' | 'expense_categorize' | 'propose_grant_allocation' | 'program-create' | null {
  const wantsGrantOutcome =
    /\b(?:declined|rejected|funded|awarded)\b.*\b(?:record|log|mark|update|stage)\b|\b(?:record|log|mark|update|stage)\b.*\b(?:outcome|declined|funded)\b/i.test(
      message,
    ) &&
    recordsConsulted.some((r) => r.tool === 'list_grant_applications' && r.records > 0) &&
    actionTools.some(
      (t) => t.tool.name === 'grant_outcome' || t.capabilityName === 'grant_outcome',
    );
  const wantsExpenseCategorize =
    /\b(?:code|categorize|classify|tag)\b.*\b(?:transaction|expense|payment|as\s+\w+)\b/i.test(
      message,
    ) &&
    recordsConsulted.some((r) => r.tool === 'list_recent_transactions' && r.records > 0) &&
    actionTools.some(
      (t) =>
        t.tool.name === 'expense_categorize' ||
        t.capabilityName === 'expense_categorize' ||
        t.tool.name === 'stage_expense_category' ||
        t.capabilityName === 'stage_expense_category',
    );
  const wantsGrantAllocation =
    /\b(?:allocate|allocation)\b.*\b(?:grant|program|\$\d)/i.test(message) &&
    !/(?:^|\b)(?:how\s+much|what|which)\b/i.test(message.trim()) &&
    actionTools.some(
      (t) =>
        t.tool.name === 'propose_grant_allocation' ||
        t.capabilityName === 'propose_grant_allocation',
    );
  const wantsProgramCreate =
    (detectProgramImportIntent(message) ||
      (/\b(?:create|add|set\s*up|setup|launch|build|start|spin\s*up|make)\b[\s\S]{0,60}\bprograms?\b/i.test(
        message,
      ) &&
        !/\b(?:did we|have we|which programs|what programs)\b/i.test(message))) &&
    recordsConsulted.some((r) => r.records > 0) &&
    actionTools.some(
      (t) => t.tool.name === 'program-create' || t.capabilityName === 'program-create',
    );
  if (wantsGrantOutcome) return 'grant_outcome';
  if (wantsExpenseCategorize) return 'expense_categorize';
  if (wantsGrantAllocation) return 'propose_grant_allocation';
  return wantsProgramCreate ? 'program-create' : null;
}

/** The one note that sends the model back to stage what it resolved. */
export function stageAfterReadNote(targetTool: string): string {
  if (targetTool === 'program-create') {
    return (
      'You consulted the organization records, but have not staged any candidate programs ' +
      'yet. Call program-create once for each grounded program derived from the records ' +
      'to stage them for human approval, then separate your cited findings from your ' +
      'staged proposals.'
    );
  }
  return (
    `You resolved the record from the read tool, but have not staged the requested ` +
    `change yet. Call ${targetTool} now with the matching record id from the read ` +
    `result to stage it for human approval, then summarize what you staged.`
  );
}
