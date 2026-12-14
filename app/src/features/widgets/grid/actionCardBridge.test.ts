import { describe, expect, it } from 'vitest';
import { FileText } from 'lucide-react';
import type { StakeholderRoomDefinition } from '@api';
import { CASEWORKER_HOUSEHOLD_CARD_POLICY } from './cardAccessPolicy';
import { cardRegistry, type CardModule } from './cardModule';
import { defineCard } from './cardSizes';
import {
  buildUnifiedWorkspaceCatalog,
  fromNonprofitCardModule,
  fromStakeholderCardDefinition,
} from './actionCardBridge';

const makeNonprofitModule = (key: string, confidential = false): CardModule => ({
  card: defineCard({
    key,
    title: 'Case Intake',
    page: 'programs',
    group: 'programs',
    size: 'fixed',
    accessPolicy: confidential ? CASEWORKER_HOUSEHOLD_CARD_POLICY : undefined,
  }),
  icon: FileText,
  popup: { size: 'lg', sentence: 'Manage program intake' },
  useCardState: () => ({ status: 'ready' }),
  stencil: { kind: 'figure', useModel: () => ({ value: { display: '0' }, line: '' }) },
  expanded: {
    kind: 'dossier-split',
    useModel: () => ({
      listTitle: 'Intake',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: '',
    }),
  },
  capture: { label: 'Log intake', onTrigger: () => undefined },
});

const foundationRoom: StakeholderRoomDefinition = {
  key: 'portfolio',
  label: 'Portfolio',
  icon: 'Layers',
  railOrder: 1,
  cards: [
    {
      key: 'foundation.drawdowns',
      title: 'Milestone Drawdowns',
      defaultSpan: '2x1',
      source: 'Foundation GMS',
      actionId: 'foundations.drawdowns.verify',
      authority: 'approve',
      lineage: {
        apiBarrel: '@api',
        edgeFunction: 'clearinghouse-orchestrate',
        tables: ['foundation_grant_tranches'],
        rlsRule: 'foundation_principal_member',
      },
      emptyState: {
        heading: 'No tranches waiting',
        sentence: 'Grantee milestone reports will appear here for verification.',
        actionLabel: 'Verify drawdown',
        actionTarget: 'tab:portfolio',
      },
    },
  ],
};

describe('actionCardBridge', () => {
  it('infers restricted_never_share for confidential Nonprofit case cards', () => {
    const confidentialContract = fromNonprofitCardModule(makeNonprofitModule('intake', true));
    expect(confidentialContract.confidentiality).toBe('restricted_never_share');
    expect(confidentialContract.actions[0]?.label).toBe('Log intake');

    const standardContract = fromNonprofitCardModule(makeNonprofitModule('summary', false));
    expect(standardContract.confidentiality).toBe('standard');
  });

  it('maps Stakeholder catalog definitions and authority onto ActionCardContract', () => {
    const contract = fromStakeholderCardDefinition(
      'foundation',
      foundationRoom.key,
      foundationRoom.cards[0]!,
    );
    expect(contract.contractKey).toBe('foundation.drawdowns');
    expect(contract.workspaceKinds).toEqual(['foundation']);
    expect(contract.actions).toEqual([
      {
        id: 'foundations.drawdowns.verify',
        label: 'Verify drawdown',
        authority: 'governed_approve',
      },
    ]);
  });

  it('merges Nonprofit registries and Stakeholder rooms into one unified catalog map', () => {
    const registry = cardRegistry('programs', [makeNonprofitModule('summary', false)]);
    const catalog = buildUnifiedWorkspaceCatalog({
      nonprofitRegistries: [registry],
      stakeholderRooms: [{ kind: 'foundation', room: foundationRoom }],
    });

    expect(catalog.size).toBe(2);
    expect(catalog.has('summary')).toBe(true);
    expect(catalog.has('foundation.drawdowns')).toBe(true);
  });
});
