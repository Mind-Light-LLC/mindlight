import type { StakeholderCardDefinition, StakeholderCardLineage } from './stakeholderCardParts';

type CardBuilder = (
  key: string,
  title: string,
  defaultSpan: StakeholderCardDefinition['defaultSpan'],
  source: string,
  lineage: StakeholderCardLineage,
  empty: [string, string, string, string],
  opts?: Partial<
    Pick<
      StakeholderCardDefinition,
      | 'actionId'
      | 'authority'
      | 'documentTitle'
      | 'documentClause'
      | 'defaultRelayTarget'
      | 'stencil'
    >
  >,
) => StakeholderCardDefinition;

export function buildSharedStakeholderCards(
  L: Record<'approvals' | 'custom' | 'members' | 'grants2way', StakeholderCardLineage>,
  card: CardBuilder,
) {
  return {
    needsYou: card(
      'needs-you',
      'Needs you',
      '2x1',
      'From approvals waiting on a named person',
      L.approvals,
      [
        'Nothing is waiting on you',
        'Staged actions that need your approval will land here.',
        'Open approvals',
        'tab:home',
      ],
      {
        authority: 'approve',
        documentTitle: 'Staged Governance Approvals Queue.pdf',
        documentClause:
          'Every staged write requires an authorized human sign-off before execution.',
        stencil: { kind: 'actions' },
      },
    ),
    customWorkspaces: card(
      'custom-workspaces',
      'Your workspaces',
      '4x1',
      'From workspaces your team built',
      L.custom,
      [
        'Build a workspace',
        'Describe what you track, or upload a CSV, and Phil drafts the cards for you to confirm.',
        'Describe a workspace',
        'genesis:describe',
      ],
      {
        actionId: 'charities.workspace.compose_card',
        authority: 'approve',
        documentTitle: 'Custom V8 Workspace and Card Descriptor.pdf',
        documentClause:
          'D-2026-10-06d: Sharing publishes the widget descriptor only, never org data.',
        defaultRelayTarget: 'public_site_grid',
        stencil: { kind: 'setup' },
      },
    ),
    people: card(
      'people',
      'People and roles',
      '2x1',
      'From account memberships',
      L.members,
      [
        'Only you so far',
        'Invite the people who share this account and set what each can do.',
        'Invite someone',
        'settings:team-permissions',
      ],
      { authority: 'approve', stencil: { kind: 'roster' } },
    ),
    connections: card(
      'connections',
      'Connected nonprofits',
      '2x2',
      'From active workspace grants',
      L.grants2way,
      [
        'No connections yet',
        'A nonprofit shares a room with you through an invite link. Nothing is shared until both sides accept.',
        'Accept an invite',
        'settings:integrations',
      ],
      { authority: 'auto', stencil: { kind: 'roster' } },
    ),
  };
}
