import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, findStakeholderRoom } from '@api';
import {
  CATALOG_ICON_MAP,
  StakeholderCardFace,
  iconForStakeholderCard,
} from './StakeholderCardFace';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';

describe('StakeholderCardFace', () => {
  it('renders empty-state door with honest Not recorded / Not connected posture without in-card action button and hides size labels outside Arrange mode', () => {
    const card = STAKEHOLDER_CARD_CATALOG.board.primaryRooms[0].cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const onEmptyAction = vi.fn();

    expect(CATALOG_ICON_MAP.ShieldCheck).toBeDefined();
    expect(iconForStakeholderCard(card.key, 'ShieldCheck')).toBeDefined();
    render(
      <StakeholderCardFace
        card={card}
        roomIconName="ShieldCheck"
        sizeSpan="2x1"
        data={data}
        arranging={false}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={onEmptyAction}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );

    expect(screen.queryByText('2x1')).not.toBeInTheDocument();
    expect(screen.queryByTestId(`span-label-${card.key}`)).not.toBeInTheDocument();
    expect(screen.getByTestId(`empty-status-${card.key}`)).toHaveTextContent(
      /^(Not recorded|Not connected)$/,
    );
    expect(screen.getByTestId(`provenance-badge-${card.key}`)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: card.emptyState.actionLabel })).toBeNull();
  });

  it('shows size span labels only in Arrange mode', () => {
    const card = STAKEHOLDER_CARD_CATALOG.board.primaryRooms[0].cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    render(
      <StakeholderCardFace
        card={card}
        roomIconName="ShieldCheck"
        sizeSpan="2x2"
        data={data}
        arranging
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={vi.fn()}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );

    expect(screen.getByTestId(`span-label-${card.key}`)).toHaveTextContent('2x2');
  });

  it('hides bottom-right authority badge for auto cards unless viewOnly is set, and shows actionable badges for approve/human_only cards', () => {
    const autoCard = STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms
      .flatMap((r) => r.cards)
      .find((c) => !c.authority || c.authority === 'auto')!;
    const humanCard = findStakeholderRoom('foundation', 'drawdowns')!.cards.find(
      (c) => c.authority === 'human_only',
    )!;

    const autoData = {
      ...deriveStakeholderCardData(autoCard, EMPTY_STAKEHOLDER_BUNDLE),
      isEmpty: false,
      headlineValue: '$42,000',
      headlineUnit: 'available',
    };

    const { rerender } = render(
      <StakeholderCardFace
        card={autoCard}
        roomIconName="DollarSign"
        sizeSpan="1x1"
        data={autoData}
        arranging={false}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={vi.fn()}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );

    expect(screen.queryByTestId(`authority-badge-${autoCard.key}`)).not.toBeInTheDocument();
    expect(screen.getByText('$42,000')).toHaveStyle({ fontVariantNumeric: 'tabular-nums' });

    rerender(
      <StakeholderCardFace
        card={autoCard}
        roomIconName="DollarSign"
        sizeSpan="1x1"
        data={autoData}
        arranging={false}
        viewOnly="Finance"
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={vi.fn()}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );

    expect(screen.getByTestId(`view-only-badge-${autoCard.key}`)).toHaveTextContent('View only');

    rerender(
      <StakeholderCardFace
        card={humanCard}
        roomIconName="ShieldCheck"
        sizeSpan="2x1"
        data={deriveStakeholderCardData(humanCard, EMPTY_STAKEHOLDER_BUNDLE)}
        arranging={false}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={vi.fn()}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );

    expect(screen.getByTestId(`authority-badge-${humanCard.key}`)).toHaveTextContent('Human-Only');
  });

  it('prevents double-fire on child stencil row clicks via CONTROL guard and passes CardPopupFilter', () => {
    const card = STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms[1].cards[2];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const onOpenCard = vi.fn();

    render(
      <StakeholderCardFace
        card={card}
        roomIconName="Zap"
        sizeSpan="2x1"
        data={{
          ...base,
          isEmpty: false,
          stencilPayload: {
            kind: 'actions',
            total: 1,
            unit: 'to approve',
            items: [{ id: 'batch-1', title: 'Approve Acme match batch' }],
            zeroLine: 'No matches staged',
          },
        }}
        arranging={false}
        onOpenCard={onOpenCard}
        onOpenCitation={vi.fn()}
        onEmptyAction={vi.fn()}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );

    expect(screen.getByTestId(`stakeholder-card-${card.key}`)).toHaveAttribute(
      'data-state',
      'ready',
    );
    fireEvent.click(screen.getByRole('button', { name: /Approve Acme match batch/i }));
    expect(onOpenCard).toHaveBeenCalledTimes(1);
    expect(onOpenCard).toHaveBeenCalledWith(card, { item: 'batch-1' });
  });

  it('supports loading, error, not-connected, stale, summary visibility, and setup Start callback', () => {
    const card = findStakeholderRoom('foundation', 'drawdowns')!.cards[0];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const onRetry = vi.fn();
    const onEmptyAction = vi.fn();

    const { rerender } = render(
      <StakeholderCardFace
        card={card}
        roomIconName="DollarSign"
        sizeSpan="2x1"
        data={{ ...base, cardState: 'loading' }}
        arranging={false}
        onRetry={onRetry}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={onEmptyAction}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );
    expect(screen.getByTestId(`stakeholder-card-${card.key}`)).toHaveAttribute(
      'data-state',
      'loading',
    );

    rerender(
      <StakeholderCardFace
        card={card}
        roomIconName="DollarSign"
        sizeSpan="2x1"
        data={{ ...base, cardState: 'error' }}
        arranging={false}
        onRetry={onRetry}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={onEmptyAction}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );
    expect(screen.getByTestId(`stakeholder-card-${card.key}`)).toHaveAttribute(
      'data-state',
      'error',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <StakeholderCardFace
        card={card}
        roomIconName="DollarSign"
        sizeSpan="2x1"
        data={{
          ...base,
          isEmpty: false,
          stencilPayload: {
            kind: 'roster',
            total: 2,
            unit: 'grantees',
            members: [
              {
                id: 'g1',
                title: 'Oakland Pantry',
                status: { label: 'Active', tone: 'ok' },
                kind: 'organization',
              },
            ],
            byStatus: [{ label: 'Active', tone: 'ok', count: 2 }],
            zeroLine: 'No grantees',
          },
        }}
        visibility="summary"
        stale={{ updated: '10:00 AM' }}
        arranging={false}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={onEmptyAction}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );
    expect(screen.getByTestId(`stakeholder-card-${card.key}`)).toHaveAttribute(
      'data-state',
      'stale',
    );
    expect(screen.getByTestId('card-stale')).toBeInTheDocument();
    expect(screen.queryByText('Oakland Pantry')).not.toBeInTheDocument();

    rerender(
      <StakeholderCardFace
        card={card}
        roomIconName="DollarSign"
        sizeSpan="2x1"
        data={{
          ...base,
          isEmpty: false,
          stencilPayload: {
            kind: 'setup',
            title: 'Connect room',
            message: 'Start connecting',
            startLabel: 'Connect now',
            actionTarget: 'settings:integrations',
          },
        }}
        arranging={false}
        onOpenCard={vi.fn()}
        onOpenCitation={vi.fn()}
        onEmptyAction={onEmptyAction}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Connect now' }));
    expect(onEmptyAction).toHaveBeenCalledWith('settings:integrations', card);
  });

  it('renders cleanly in phone (< 640px) matchMedia mode without throwing or leaking summary data', () => {
    const card = STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms[1].cards[2];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const query = vi.fn((media: string) => ({
      media,
      matches: media === '(max-width: 639px)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('matchMedia', query);
    try {
      const { rerender } = render(
        <StakeholderCardFace
          card={card}
          roomIconName="Zap"
          sizeSpan="1x1"
          data={{
            ...base,
            isEmpty: false,
            stencilPayload: {
              kind: 'actions',
              total: 3,
              unit: 'waiting',
              items: [{ id: 'act-phone', title: 'Private donor action' }],
              zeroLine: 'None',
            },
          }}
          arranging={false}
          onOpenCard={vi.fn()}
          onOpenCitation={vi.fn()}
          onEmptyAction={vi.fn()}
          onChangeSpan={vi.fn()}
          onHideCard={vi.fn()}
        />,
      );
      expect(query).toHaveBeenCalledWith('(max-width: 639px)');
      expect(screen.getByTestId(`stakeholder-card-${card.key}`)).toHaveAttribute(
        'data-state',
        'ready',
      );
      expect(screen.queryByText('Private donor action')).not.toBeInTheDocument();

      rerender(
        <StakeholderCardFace
          card={card}
          roomIconName="Zap"
          sizeSpan="2x2"
          visibility="summary"
          data={{
            ...base,
            isEmpty: false,
            stencilPayload: {
              kind: 'actions',
              total: 3,
              unit: 'waiting',
              items: [{ id: 'act-phone', title: 'Private donor action' }],
              zeroLine: 'None',
              actionLabel: 'Review',
            },
          }}
          arranging={false}
          onOpenCard={vi.fn()}
          onOpenCitation={vi.fn()}
          onEmptyAction={vi.fn()}
          onChangeSpan={vi.fn()}
          onHideCard={vi.fn()}
        />,
      );
      expect(screen.queryByText('Private donor action')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
