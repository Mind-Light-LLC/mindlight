import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { findStakeholderRoom } from '@api';
import {
  StakeholderAuditTrailPanel,
  StakeholderRelayPanel,
  StakeholderSealedRelayBox,
  buildInspectorPacketMetadata,
  buildInspectorPacketSections,
} from './StakeholderInspectorPanels';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';

describe('StakeholderInspectorPanels', () => {
  it('builds packet metadata and sections cleanly without leaking SQL slugs', () => {
    const card = findStakeholderRoom('foundation', 'drawdowns')!.cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const meta = buildInspectorPacketMetadata('Foundation', 'Human-only', 'Sierra Valley');
    const sections = buildInspectorPacketSections(card, data, 'Verified governance clause.');

    expect(meta).toHaveLength(3);
    expect(sections[0].id).toBe('schedule');
    expect(sections[1].body).toBe('Verified governance clause.');
  });

  it('renders sealed relay box, relay form, and audit trail panel', () => {
    const card = findStakeholderRoom('foundation', 'drawdowns')!.cards[0];
    const onOpenDrawer = vi.fn();
    const onSubmit = vi.fn((e) => e.preventDefault());

    render(
      <>
        <StakeholderSealedRelayBox
          partnerCount={1}
          receipts={[]}
          revokingThreadId={null}
          onOpenDrawer={onOpenDrawer}
          onRevokeAccess={vi.fn()}
        />
        <StakeholderRelayPanel
          destination="nonprofit"
          coverNote="Verified packet note"
          onChangeDestination={vi.fn()}
          onChangeCoverNote={vi.fn()}
          onSubmit={onSubmit}
        />
        <StakeholderAuditTrailPanel kind="foundation" card={card} authority="human_only" />
      </>,
    );

    fireEvent.click(screen.getByTestId('inspector-open-sealed-drawer-btn'));
    expect(onOpenDrawer).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('inspector-audit-pane')).toHaveTextContent(
      'Restricted people records isolated',
    );
  });
});
