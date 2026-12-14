/**
 * One-line, no-PII summaries for audit rows. Pure: built only from the
 * server-projected fields (action name, status), never from payloads, titles,
 * or free text, following the teamSystemEvents precedent (no donor names,
 * emails, or amounts tied to identity).
 */
import type { OrgActivityRow } from '@api';

const EXACT_SUMMARIES: Record<string, string> = {
  // audit_logs actions
  grant_approve: 'Approved a grant application',
  grant_submit: 'Submitted a grant application',
  grant_outcome: 'Recorded a grant outcome',
  grant_draft: 'Drafted a grant application',
  mission_seed: 'Set up the organization mission',
  mission_edit: 'Updated the organization mission',
  'phil.turn': 'Phil completed a chat turn',
  'phil.v3.turn': 'Phil completed a chat turn',
  'member-task-assign': 'Assigned a task to a teammate',
  // phil_governance_events action names
  memory_promote: 'Saved something Phil learned',
  memory_update: 'Updated a memory entry',
  memory_correct: 'Corrected a memory entry',
  memory_forget: 'Removed a memory entry',
  memory_document_save: 'Saved the organization narrative',
  memory_document_compile: 'Recompiled the organization narrative',
  work_item_create: 'Drafted work for approval',
  work_item_update: 'Updated a drafted work item',
  work_item_approve: 'Approved and ran a work item',
  work_item_reject: 'Declined a drafted work item',
  work_item_execute: 'Ran an approved work item',
};

const PREFIX_SUMMARIES: Array<{ prefix: string; summary: string }> = [
  { prefix: 'phil.grant_', summary: 'Phil worked on a grant' },
  { prefix: 'phil.mission_', summary: 'Phil worked on the organization mission' },
  { prefix: 'phil.v3.grant_', summary: 'Phil worked on a grant' },
  { prefix: 'phil.v3.mission_', summary: 'Phil worked on the organization mission' },
  { prefix: 'phil.v3.', summary: 'Phil completed a task' },
  { prefix: 'phil.', summary: 'Phil completed a task' },
  { prefix: 'memory_document', summary: 'Updated the organization narrative' },
  { prefix: 'memory_', summary: 'Updated organizational memory' },
  { prefix: 'work_item_', summary: 'Worked the approval queue' },
  { prefix: 'mission_ledger.', summary: 'Updated the organization mission' },
  { prefix: 'grant-', summary: 'Worked on a grant' },
  { prefix: 'grant_', summary: 'Worked on a grant' },
  { prefix: 'program-', summary: 'Worked on a program' },
  { prefix: 'donor-', summary: 'Worked on donor records' },
];

/** Human one-liner for a row. Unknown actions get an honest generic line. */
export function buildAuditSummary(row: OrgActivityRow): string {
  const exact = EXACT_SUMMARIES[row.actionName];
  if (exact) return exact;
  for (const { prefix, summary } of PREFIX_SUMMARIES) {
    if (row.actionName.startsWith(prefix)) return summary;
  }
  return 'Recorded workspace activity';
}

/** Short status pill copy; null when the status carries no signal. */
export function auditStatusLabel(row: OrgActivityRow): string | null {
  if (row.status === 'pending_approval') return 'Waiting for approval';
  if (row.status === 'executed') return 'Done';
  if (row.status === 'rejected') return 'Declined';
  return null;
}
