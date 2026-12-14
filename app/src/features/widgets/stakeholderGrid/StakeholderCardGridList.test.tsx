import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { roomsForStakeholder } from '@api';
import { StakeholderCardGridList } from './StakeholderCardGridList';
import { EMPTY_STAKEHOLDER_BUNDLE } from './useStakeholderRoomData';

afterEach(() => {
  cleanup();
});

const MOCK_PHIL_BRIDGE = {
  openPhilCitation: vi.fn(),
  openPhilCsvMapper: vi.fn(),
  askPhilFromStakeholderSurface: vi.fn(),
};

describe('StakeholderCardGridList', () => {
  it('renders empty workspace well when emptyByPolicy is true with zero visible cards', () => {
    render(
      <StakeholderCardGridList
        kind="foundation"
        roomLabel="Portfolio"
        roomIconName="LayoutDashboard"
        emptyByPolicy
        visibleCards={[]}
        bundle={EMPTY_STAKEHOLDER_BUNDLE}
        arranging={false}
        philBridge={MOCK_PHIL_BRIDGE}
        onReload={vi.fn()}
        onOpenInspector={vi.fn()}
        onEmptyAction={vi.fn()}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );

    expect(screen.getByTestId('stakeholder-empty-workspace-well')).toBeInTheDocument();
  });

  it('renders visible stakeholder cards and routes card open clicks to onOpenInspector', () => {
    const room = roomsForStakeholder('foundation')[0];
    const firstCard = room.cards[0];
    const onOpenInspector = vi.fn();

    render(
      <StakeholderCardGridList
        kind="foundation"
        roomLabel={room.label}
        roomIconName={room.iconName}
        emptyByPolicy={false}
        visibleCards={[
          {
            definition: firstCard,
            sizeSpan: firstCard.defaultSpan,
            sortOrder: 0,
            hidden: false,
          },
        ]}
        bundle={EMPTY_STAKEHOLDER_BUNDLE}
        arranging={false}
        philBridge={MOCK_PHIL_BRIDGE}
        onReload={vi.fn()}
        onOpenInspector={onOpenInspector}
        onEmptyAction={vi.fn()}
        onChangeSpan={vi.fn()}
        onHideCard={vi.fn()}
      />,
    );

    expect(screen.getByTestId(`stakeholder-card-${firstCard.key}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `Open ${firstCard.title}` }));
    expect(onOpenInspector).toHaveBeenCalledWith(firstCard.key, 'records', undefined);
  });
});
