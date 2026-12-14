/**
 * Action-to-workspace manifest: resolves an audit row to the workspace whose
 * icon and accent it wears. Rules are a typed, first-match-wins list seeded
 * from the codebase's actual action strings; anything unmapped falls back to
 * Phil (gold, Brain glyph). Presentation resolves labels/icons from
 * `NAV_ITEMS` and accents from `accentForTab`, both via the phil barrel
 * (resolved inside functions, never at module top level, for barrel-cycle
 * safety).
 */
import type { LucideIcon } from 'lucide-react';
import { Brain, LayoutDashboard, Settings } from 'lucide-react';
import { NAV_ITEMS, accentForTab } from '@features/phil';
import type { OrgActivityRow } from '@api';

export type AuditWorkspaceId =
  | 'home'
  | 'phil'
  | 'grants'
  | 'donors'
  | 'programs'
  | 'campaigns'
  | 'financials'
  | 'team'
  | 'events'
  | 'settings'
  | 'verification';

export type AuditRuleMatch =
  | { field: 'governance.action_name'; op: 'exact' | 'prefix'; value: string }
  | { field: 'governance.target_type'; op: 'exact'; value: string }
  | { field: 'audit.action'; op: 'exact' | 'prefix'; value: string }
  | { field: 'capability_key'; op: 'prefix'; value: string };

export interface AuditWorkspaceRule {
  match: AuditRuleMatch;
  workspace: AuditWorkspaceId;
}

export const AUDIT_FALLBACK_WORKSPACE: AuditWorkspaceId = 'phil';

/** First match wins. Seeded from verified action strings in the codebase. */
export const AUDIT_WORKSPACE_RULES: readonly AuditWorkspaceRule[] = [
  // Grants pipeline (audit_logs writers + Phil grant actions; phil.v3.* kept for historical rows).
  { match: { field: 'audit.action', op: 'exact', value: 'grant_approve' }, workspace: 'grants' },
  { match: { field: 'audit.action', op: 'exact', value: 'grant_submit' }, workspace: 'grants' },
  { match: { field: 'audit.action', op: 'exact', value: 'grant_outcome' }, workspace: 'grants' },
  { match: { field: 'audit.action', op: 'exact', value: 'grant_draft' }, workspace: 'grants' },
  { match: { field: 'audit.action', op: 'prefix', value: 'phil.grant_' }, workspace: 'grants' },
  { match: { field: 'audit.action', op: 'prefix', value: 'phil.v3.grant_' }, workspace: 'grants' },
  { match: { field: 'audit.action', op: 'prefix', value: 'grant-' }, workspace: 'grants' },
  // Mission Ledger writes land on Home (the mission surface).
  { match: { field: 'audit.action', op: 'exact', value: 'mission_seed' }, workspace: 'home' },
  { match: { field: 'audit.action', op: 'exact', value: 'mission_edit' }, workspace: 'home' },
  { match: { field: 'audit.action', op: 'prefix', value: 'phil.mission_' }, workspace: 'home' },
  { match: { field: 'audit.action', op: 'prefix', value: 'phil.v3.mission_' }, workspace: 'home' },
  { match: { field: 'audit.action', op: 'prefix', value: 'mission_ledger.' }, workspace: 'home' },
  // Phil chat turns.
  { match: { field: 'audit.action', op: 'exact', value: 'phil.turn' }, workspace: 'phil' },
  { match: { field: 'audit.action', op: 'exact', value: 'phil.v3.turn' }, workspace: 'phil' },
  // Memory governance stays with Phil.
  { match: { field: 'governance.action_name', op: 'prefix', value: 'memory_' }, workspace: 'phil' },
  {
    match: { field: 'governance.target_type', op: 'exact', value: 'phil_memory_entries' },
    workspace: 'phil',
  },
  {
    match: { field: 'governance.target_type', op: 'exact', value: 'phil_memory_documents' },
    workspace: 'phil',
  },
  // Work items resolve via their capability key.
  { match: { field: 'capability_key', op: 'prefix', value: 'grants.' }, workspace: 'grants' },
  { match: { field: 'capability_key', op: 'prefix', value: 'programs.' }, workspace: 'programs' },
  { match: { field: 'capability_key', op: 'prefix', value: 'donors.' }, workspace: 'donors' },
  { match: { field: 'capability_key', op: 'prefix', value: 'program' }, workspace: 'programs' },
  // Domain-prefixed audit actions.
  { match: { field: 'audit.action', op: 'prefix', value: 'program-' }, workspace: 'programs' },
  { match: { field: 'audit.action', op: 'prefix', value: 'donor-' }, workspace: 'donors' },
  { match: { field: 'audit.action', op: 'exact', value: 'member-task-assign' }, workspace: 'team' },
  // DB-trigger actions, which are UNDERSCORED and so match none of the
  // hyphenated rules above. `audit_dashboard_entity_created` fires on INSERT
  // into nonprofit_programs / campaigns / nonprofit_events /
  // volunteer_opportunities and writes `<thing>_created`. Every one of those
  // rows was falling through to AUDIT_FALLBACK_WORKSPACE, so a program a
  // HUMAN created rendered in the audit feed as Phil's work. Confirmed live
  // 2026-08-17: 30 `program_created`, 30 `opportunity_created`, 8
  // `event_created`, 7 `campaign_created` rows, all mis-attributed.
  {
    match: { field: 'audit.action', op: 'exact', value: 'program_created' },
    workspace: 'programs',
  },
  {
    match: { field: 'audit.action', op: 'exact', value: 'campaign_created' },
    workspace: 'campaigns',
  },
  { match: { field: 'audit.action', op: 'exact', value: 'event_created' }, workspace: 'events' },
  // Volunteer opportunities resolve to TEAM, not a workspace of their own:
  // volunteers live under Team, and `AuditWorkspaceId` has no volunteers member.
  {
    match: { field: 'audit.action', op: 'exact', value: 'opportunity_created' },
    workspace: 'team',
  },
  // Table-level DB audit actions, written as `<table>_<op>` by fn_audit_log and
  // fn_audit_log_slim. These are UNDERSCORED, so none of the hyphenated rules
  // above reach them and without these two they land on the Phil fallback:
  // a grant a person edited would read as Phil's work.
  {
    match: { field: 'audit.action', op: 'prefix', value: 'nonprofit_grant_applications_' },
    workspace: 'grants',
  },
  {
    match: { field: 'audit.action', op: 'prefix', value: 'nonprofit_programs_' },
    workspace: 'programs',
  },
];

function ruleMatches(rule: AuditWorkspaceRule, row: OrgActivityRow): boolean {
  const { match } = rule;
  switch (match.field) {
    case 'governance.action_name': {
      if (row.source !== 'governance') return false;
      return match.op === 'exact'
        ? row.actionName === match.value
        : row.actionName.startsWith(match.value);
    }
    case 'governance.target_type': {
      if (row.source !== 'governance') return false;
      return row.targetType === match.value;
    }
    case 'audit.action': {
      if (row.source !== 'audit') return false;
      return match.op === 'exact'
        ? row.actionName === match.value
        : row.actionName.startsWith(match.value);
    }
    case 'capability_key': {
      if (!row.capabilityKey) return false;
      return row.capabilityKey.startsWith(match.value);
    }
    default:
      return false;
  }
}

/** Resolve a row to its workspace; unmapped actions land on the fallback. */
export function resolveAuditWorkspace(row: OrgActivityRow): AuditWorkspaceId {
  for (const rule of AUDIT_WORKSPACE_RULES) {
    if (ruleMatches(rule, row)) return rule.workspace;
  }
  return AUDIT_FALLBACK_WORKSPACE;
}

export interface AuditWorkspacePresentation {
  label: string;
  icon: LucideIcon;
  accentHex: string;
}

/** Ids without a NAV_ITEMS entry (or with a hub-specific treatment). */
const PRESENTATION_OVERRIDES: Partial<
  Record<AuditWorkspaceId, { label: string; icon: LucideIcon }>
> = {
  home: { label: 'Home', icon: LayoutDashboard },
  settings: { label: 'Settings', icon: Settings },
  // Fallback identity: Phil reads as the gold Brain, not the chat bubble.
  phil: { label: 'Phil', icon: Brain },
};

/** Label + icon from the nav manifest, accent from the workspace accent map. */
export function auditWorkspacePresentation(id: AuditWorkspaceId): AuditWorkspacePresentation {
  const override = PRESENTATION_OVERRIDES[id];
  if (override) return { ...override, accentHex: accentForTab(id) };
  const navItem = NAV_ITEMS.find((item) => item.id === id);
  return {
    label: navItem?.label ?? id.charAt(0).toUpperCase() + id.slice(1),
    icon: navItem?.icon ?? Brain,
    accentHex: accentForTab(id),
  };
}
