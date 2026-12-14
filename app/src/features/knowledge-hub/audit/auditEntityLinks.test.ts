import { describe, expect, it } from 'vitest';

import { CHIP_KIND_TAB, resolveAuditEntityChip } from './auditEntityLinks';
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

describe('resolveAuditEntityChip', () => {
  it('maps governance work item targets to a task chip with the record id', () => {
    const chip = resolveAuditEntityChip(
      makeRow({ source: 'governance', targetType: 'phil_work_items', targetId: 'wi-9' }),
    );
    expect(chip).toEqual({ kind: 'task', label: 'Work item', id: 'wi-9' });
  });

  it('returns no chip for governance rows without a mapped target', () => {
    expect(
      resolveAuditEntityChip(
        makeRow({ source: 'governance', targetType: 'phil_memory_entries', targetId: 'm-1' }),
      ),
    ).toBeNull();
    expect(resolveAuditEntityChip(makeRow({ source: 'governance' }))).toBeNull();
  });

  it('maps audit actions to typed chips by prefix', () => {
    expect(resolveAuditEntityChip(makeRow({ actionName: 'grant_submit' }))?.kind).toBe('grant');
    expect(resolveAuditEntityChip(makeRow({ actionName: 'phil.v3.grant_run' }))?.kind).toBe(
      'grant',
    );
    expect(resolveAuditEntityChip(makeRow({ actionName: 'mission_edit' }))?.kind).toBe('nonprofit');
    expect(resolveAuditEntityChip(makeRow({ actionName: 'program-create' }))?.kind).toBe('program');
    expect(resolveAuditEntityChip(makeRow({ actionName: 'donor-note' }))?.kind).toBe('donation');
    expect(resolveAuditEntityChip(makeRow({ actionName: 'member-task-assign' }))?.kind).toBe(
      'task',
    );
  });

  it('returns null for unmapped audit actions', () => {
    expect(resolveAuditEntityChip(makeRow({ actionName: 'something-else' }))).toBeNull();
  });

  it('labels chips with generic descriptors, never payload text', () => {
    const chip = resolveAuditEntityChip(makeRow({ actionName: 'grant_submit' }));
    expect(chip?.label).toBe('Grant application');
  });

  it('routes every chip kind used here to a workspace tab', () => {
    for (const kind of ['grant', 'program', 'donation', 'task', 'nonprofit'] as const) {
      expect(CHIP_KIND_TAB[kind]).toBeTruthy();
    }
  });
});
