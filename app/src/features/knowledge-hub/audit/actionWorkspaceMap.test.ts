import { describe, expect, it, vi } from 'vitest';

// Use the real navigation manifest (via importActual, not the giant barrel) so
// the test proves the seed rules resolve against the live accent map.
vi.mock('@features/phil', async () => {
  const navigation = await vi.importActual<Record<string, unknown>>('../../phil/shell/navigation');
  return navigation;
});

import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import {
  AUDIT_FALLBACK_WORKSPACE,
  AUDIT_WORKSPACE_RULES,
  auditWorkspacePresentation,
  resolveAuditWorkspace,
  type AuditWorkspaceId,
} from './actionWorkspaceMap';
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

const ALL_WORKSPACE_IDS: AuditWorkspaceId[] = [
  'home',
  'phil',
  'grants',
  'donors',
  'programs',
  'campaigns',
  'financials',
  'team',
  'events',
  'settings',
  'verification',
];

describe('resolveAuditWorkspace', () => {
  it('resolves every seed rule to its workspace', () => {
    for (const rule of AUDIT_WORKSPACE_RULES) {
      const { match } = rule;
      const row =
        match.field === 'governance.action_name'
          ? makeRow({
              source: 'governance',
              actionName: `${match.value}${match.op === 'prefix' ? 'x' : ''}`,
            })
          : match.field === 'governance.target_type'
            ? makeRow({
                source: 'governance',
                actionName: 'zzz_unmatched',
                targetType: match.value,
              })
            : match.field === 'audit.action'
              ? makeRow({
                  source: 'audit',
                  actionName: `${match.value}${match.op === 'prefix' ? 'x' : ''}`,
                })
              : makeRow({
                  source: 'governance',
                  actionName: 'zzz_unmatched',
                  capabilityKey: `${match.value}x`,
                });
      expect(resolveAuditWorkspace(row)).toBe(rule.workspace);
    }
  });

  // The DB-trigger family writes UNDERSCORED action names, which match none of
  // the hyphenated rules. Before 2026-08-17 every one of these fell through to
  // the Phil fallback, so work a HUMAN did read as Phil's in the audit feed.
  it.each([
    ['program_created', 'programs'],
    ['campaign_created', 'campaigns'],
    ['event_created', 'events'],
    // Volunteers live under Team, so the opportunity trigger resolves there.
    ['opportunity_created', 'team'],
  ])('routes the DB-trigger action %s to %s', (actionName, expected) => {
    expect(resolveAuditWorkspace(makeRow({ source: 'audit', actionName }))).toBe(expected);
  });

  it('does not route an underscored action to the Phil fallback', () => {
    expect(
      resolveAuditWorkspace(makeRow({ source: 'audit', actionName: 'program_created' })),
    ).not.toBe(AUDIT_FALLBACK_WORKSPACE);
  });

  // fn_audit_log / fn_audit_log_slim write `<table>_<op>`, which is UNDERSCORED
  // and matches none of the hyphenated Phil-action rules.
  it.each([
    ['nonprofit_grant_applications_insert', 'grants'],
    ['nonprofit_grant_applications_update', 'grants'],
    ['nonprofit_grant_applications_delete', 'grants'],
    ['nonprofit_programs_update', 'programs'],
    ['nonprofit_programs_delete', 'programs'],
  ])('routes the table-level audit action %s to %s', (actionName, expected) => {
    expect(resolveAuditWorkspace(makeRow({ source: 'audit', actionName }))).toBe(expected);
  });

  it('never sends a table-level audit action to the Phil fallback', () => {
    for (const actionName of ['nonprofit_grant_applications_update', 'nonprofit_programs_update']) {
      expect(resolveAuditWorkspace(makeRow({ source: 'audit', actionName }))).not.toBe(
        AUDIT_FALLBACK_WORKSPACE,
      );
    }
  });

  it('applies first-match-wins ordering', () => {
    // grant_approve matches the exact grants rule before any capability rule.
    const row = makeRow({
      source: 'audit',
      actionName: 'grant_approve',
      capabilityKey: 'donors.update',
    });
    expect(resolveAuditWorkspace(row)).toBe('grants');
  });

  it.each([
    ['phil.turn', 'phil'],
    ['phil.v3.turn', 'phil'],
    ['phil.grant_pipeline', 'grants'],
    ['phil.v3.grant_pipeline', 'grants'],
    ['phil.mission_edit', 'home'],
    ['phil.v3.mission_edit', 'home'],
  ])('routes both canonical and legacy Phil audit action %s to %s', (actionName, expected) => {
    expect(resolveAuditWorkspace(makeRow({ source: 'audit', actionName }))).toBe(expected);
  });

  it('routes work items by capability key prefix', () => {
    expect(
      resolveAuditWorkspace(
        makeRow({
          source: 'governance',
          actionName: 'work_item_approve',
          capabilityKey: 'grants.apply',
        }),
      ),
    ).toBe('grants');
    expect(
      resolveAuditWorkspace(
        makeRow({
          source: 'governance',
          actionName: 'work_item_approve',
          capabilityKey: 'programs.create',
        }),
      ),
    ).toBe('programs');
    expect(
      resolveAuditWorkspace(
        makeRow({
          source: 'governance',
          actionName: 'work_item_approve',
          capabilityKey: 'donors.note',
        }),
      ),
    ).toBe('donors');
  });

  it('falls back to phil for unmapped actions', () => {
    expect(resolveAuditWorkspace(makeRow({ actionName: 'totally-unknown' }))).toBe(
      AUDIT_FALLBACK_WORKSPACE,
    );
    expect(AUDIT_FALLBACK_WORKSPACE).toBe('phil');
  });

  it('never crosses sources: audit rules do not match governance rows', () => {
    expect(
      resolveAuditWorkspace(makeRow({ source: 'governance', actionName: 'grant_approve' })),
    ).toBe(AUDIT_FALLBACK_WORKSPACE);
  });
});

describe('auditWorkspacePresentation', () => {
  it('resolves an icon, label, and accent for every workspace id', () => {
    for (const id of ALL_WORKSPACE_IDS) {
      const presentation = auditWorkspacePresentation(id);
      expect(presentation.label.length).toBeGreaterThan(0);
      expect(typeof presentation.icon).not.toBe('undefined');
      expect(presentation.accentHex).toMatch(/^#/);
    }
  });

  it('every emitted workspace id has a mapped accent or the gold fallback', () => {
    for (const rule of AUDIT_WORKSPACE_RULES) {
      const accent = auditWorkspacePresentation(rule.workspace).accentHex;
      expect(accent).toBe(DASHBOARD_TAB_ACCENTS[rule.workspace] ?? '#D4AF37');
    }
  });

  it('renders Phil as the gold Brain identity', () => {
    const phil = auditWorkspacePresentation('phil');
    expect(phil.label).toBe('Phil');
    expect(phil.accentHex).toBe('#D4AF37');
  });
});
