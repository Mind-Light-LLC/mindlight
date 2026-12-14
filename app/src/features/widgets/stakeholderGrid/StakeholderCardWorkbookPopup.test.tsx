import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, findStakeholderRoom } from '@api';

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

import { StakeholderCardWorkbookPopup } from './StakeholderCardWorkbookPopup';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';

describe('StakeholderCardWorkbookPopup', () => {
  it('opens on Records Table by default with Ask Phil action and zero SQL/API slugs', () => {
    const card = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms[0].cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    const { container } = render(
      <StakeholderCardWorkbookPopup
        principalKind="foundation"
        card={card}
        roomIconName="Building2"
        data={data}
        orgName="Bay Area Civic Foundation"
        onClose={vi.fn()}
        onSwitchCard={vi.fn()}
        onAskPhil={vi.fn()}
      />,
    );

    expect(screen.getByText(card.title)).toBeInTheDocument();
    expect(screen.getByTestId('inspector-records-pane')).toBeInTheDocument();
    expect(screen.getByTestId('ask-phil-card-btn')).toBeInTheDocument();
    expect(container.textContent).not.toContain('@api/');
    expect(container.textContent).not.toContain(card.lineage.tables[0]);
  });

  it('uses plain human audit copy in the staged approval review modal without raw SQL table names', async () => {
    const card = findStakeholderRoom('corporate', 'volunteering')!.cards.find(
      (c) => c.key === 'shift-holds',
    )!;
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    render(
      <StakeholderCardWorkbookPopup
        principalKind="corporate"
        card={card}
        roomIconName="Calendar"
        data={data}
        orgName="Acme Cloud"
        onClose={vi.fn()}
        onSwitchCard={vi.fn()}
        onAskPhil={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('approve-shift-hold-trigger'));
    const overlay = await screen.findByTestId('phil-action-review-overlay');
    expect(overlay.textContent).not.toContain('team_volunteer_shift_holds');
    expect(overlay.textContent).not.toContain('shift_hold:');
  });

  it('renders V8 ExpandedStencilSurface in place when expandedStencil is enabled on records open', () => {
    const card = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms[0].cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    const { container } = render(
      <StakeholderCardWorkbookPopup
        principalKind="foundation"
        card={card}
        roomIconName="Building2"
        data={data}
        orgName="Bay Area Civic Foundation"
        expandedStencil={true}
        onClose={vi.fn()}
        onSwitchCard={vi.fn()}
        onAskPhil={vi.fn()}
      />,
    );

    expect(screen.getByTestId('expanded-stencil-layer')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: card.title })).toBeInTheDocument();
    expect(screen.queryByTestId('inspector-records-pane')).not.toBeInTheDocument();
    expect(container.textContent).not.toContain(card.lineage.tables[0]);
  });

  it('preserves Relay inspector pane when initialTab is relay even with expandedStencil enabled', () => {
    const card = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms[0].cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    render(
      <StakeholderCardWorkbookPopup
        principalKind="foundation"
        card={card}
        roomIconName="Building2"
        data={data}
        orgName="Bay Area Civic Foundation"
        initialTab="relay"
        expandedStencil={true}
        onClose={vi.fn()}
        onSwitchCard={vi.fn()}
        onAskPhil={vi.fn()}
      />,
    );

    expect(screen.getByTestId('inspector-relay-pane')).toBeInTheDocument();
    expect(screen.queryByTestId('expanded-stencil-layer')).not.toBeInTheDocument();
  });
});
