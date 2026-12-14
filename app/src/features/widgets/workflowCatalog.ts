import type { WidgetWorkspace } from './widgetTypes';

export interface BuiltInWorkflow {
  key: string;
  title: string;
  summary: string;
}

export const WORKFLOW_CATALOG: Record<WidgetWorkspace, readonly BuiltInWorkflow[]> = {
  grants: [
    { key: 'applications', title: 'Grant pipeline', summary: 'Find and work applications.' },
    { key: 'library', title: 'Answer Library', summary: 'Reuse reviewed answers and evidence.' },
    { key: 'playbooks', title: 'Grant Guide', summary: 'Follow the grant guide.' },
    { key: 'approvals', title: 'Approvals', summary: 'Review pending decisions.' },
    { key: 'audit', title: 'Audit log', summary: 'Read grant actions and decisions.' },
  ],
  financials: [
    { key: 'overview', title: 'Finance overview', summary: 'Review cash and money work.' },
    { key: 'income', title: 'Money In', summary: 'Track donations, grants, and other income.' },
    { key: 'funds', title: 'Funds', summary: 'Track balances and restrictions.' },
    { key: 'spending', title: 'Spending', summary: 'Record and code expenses.' },
    { key: 'tax', title: 'Reporting', summary: 'Prepare 990 and board reports.' },
  ],
  donors: [
    { key: 'today', title: 'Today', summary: 'See donor work needing attention.' },
    { key: 'directory', title: 'Directory and import', summary: 'Manage donor records.' },
    { key: 'segments', title: 'Segments', summary: 'Build and use donor groups.' },
    { key: 'commitments', title: 'Commitments', summary: 'Track pledges and follow-up.' },
    { key: 'outreach', title: 'Outreach', summary: 'Work drafts, approvals, and sends.' },
    { key: 'automations', title: 'Automations', summary: 'Review donor follow-up routines.' },
    { key: 'reports', title: 'Reports', summary: 'Read giving history and reports.' },
  ],
  programs: [
    { key: 'directory', title: 'Program workspaces', summary: 'Create and manage programs.' },
    { key: 'portfolio', title: 'Portfolio', summary: 'Review programs and funding.' },
    { key: 'templates', title: 'Program templates', summary: 'Start from a template.' },
    { key: 'people', title: 'People', summary: 'Work with people served.' },
    { key: 'enrolled', title: 'Enrolled', summary: 'Review enrollment and imports.' },
    { key: 'campaigns', title: 'Campaigns', summary: 'Review linked and general campaigns.' },
    { key: 'campaigns.case-builder', title: 'Campaign case', summary: 'Write a campaign case.' },
    { key: 'campaigns.quiet-phase', title: 'Quiet phase', summary: 'Review launch work.' },
    { key: 'campaigns.timeline', title: 'Campaign timeline', summary: 'Work campaign dates.' },
  ],
};

export function workflowFor(workspace: WidgetWorkspace, key: string): BuiltInWorkflow | null {
  return WORKFLOW_CATALOG[workspace].find((item) => item.key === key) ?? null;
}
