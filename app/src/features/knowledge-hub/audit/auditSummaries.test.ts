import { describe, expect, it } from 'vitest';

import { auditStatusLabel, buildAuditSummary } from './auditSummaries';
import type { OrgActivityRow } from '@api';

function makeRow(overrides: Partial<OrgActivityRow>): OrgActivityRow {
  return {
    id: 'row-1',
    source: 'audit',
    occurredAt: '2026-07-01T00:00:00Z',
    actionName: 'unknown',
    targetType: null,
    targetId: null,
    status: null,
    capabilityKey: null,
    actor: null,
    isAgent: false,
    ...overrides,
  };
}

describe('buildAuditSummary', () => {
  it.each([
    ['grant_approve', 'Approved a grant application'],
    ['grant_submit', 'Submitted a grant application'],
    ['grant_outcome', 'Recorded a grant outcome'],
    ['grant_draft', 'Drafted a grant application'],
    ['mission_seed', 'Set up the organization mission'],
    ['mission_edit', 'Updated the organization mission'],
    ['phil.turn', 'Phil completed a chat turn'],
    ['phil.v3.turn', 'Phil completed a chat turn'],
    ['member-task-assign', 'Assigned a task to a teammate'],
    ['memory_correct', 'Corrected a memory entry'],
    ['memory_forget', 'Removed a memory entry'],
    ['work_item_approve', 'Approved and ran a work item'],
    ['work_item_reject', 'Declined a drafted work item'],
  ])('summarizes %s', (actionName, expected) => {
    expect(buildAuditSummary(makeRow({ actionName }))).toBe(expected);
  });

  it.each([
    ['phil.grant_pipeline', 'Phil worked on a grant'],
    ['phil.mission_edit', 'Phil worked on the organization mission'],
    ['phil.connector_setup', 'Phil completed a task'],
    ['phil.v3.grant_pipeline', 'Phil worked on a grant'],
    ['program-create', 'Worked on a program'],
    ['donor-note-add', 'Worked on donor records'],
    ['memory_document_save_draft', 'Updated the organization narrative'],
  ])('summarizes the %s prefix family', (actionName, expected) => {
    expect(buildAuditSummary(makeRow({ actionName }))).toBe(expected);
  });

  it('gives unknown actions an honest generic summary', () => {
    expect(buildAuditSummary(makeRow({ actionName: 'totally-novel-action' }))).toBe(
      'Recorded workspace activity',
    );
  });

  it('never leaks payload text or PII into summaries', () => {
    // Summaries are built from the action name only; row fields that could
    // carry names never appear in the output.
    const row = makeRow({
      actionName: 'grant_submit',
      actor: {
        profileId: 'p1',
        teamMemberId: 't1',
        fullName: 'Jane Donor',
        avatarUrl: null,
        role: 'owner',
      },
    });
    const summary = buildAuditSummary(row);
    expect(summary).not.toContain('Jane');
    expect(summary).not.toMatch(/@/);
  });
});

describe('auditStatusLabel', () => {
  it('labels the statuses that carry signal and stays quiet otherwise', () => {
    expect(auditStatusLabel(makeRow({ status: 'pending_approval' }))).toBe('Waiting for approval');
    expect(auditStatusLabel(makeRow({ status: 'executed' }))).toBe('Done');
    expect(auditStatusLabel(makeRow({ status: 'rejected' }))).toBe('Declined');
    expect(auditStatusLabel(makeRow({ status: 'success' }))).toBeNull();
    expect(auditStatusLabel(makeRow({ status: null }))).toBeNull();
  });
});
