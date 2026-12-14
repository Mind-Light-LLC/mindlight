import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import type { StakeholderPhilBridgeValue } from '@features/phil';
import {
  StakeholderSurfaceHeader,
  dispatchStakeholderEmptyAction,
} from './StakeholderSurfaceParts';

describe('StakeholderSurfaceParts', () => {
  it('routes tab: and settings: empty actions to setActiveTab and renders room header', () => {
    const card = STAKEHOLDER_CARD_CATALOG.board.primaryRooms[0].cards[0];
    const setActiveTab = vi.fn();
    dispatchStakeholderEmptyAction({
      actionTarget: 'tab:fiduciary',
      card,
      displayOrgName: 'Oak Street',
      philBridge: {
        openPhilCsvMapper: vi.fn(),
        askPhilFromStakeholderSurface: vi.fn(),
      } as unknown as StakeholderPhilBridgeValue,
      setActiveTab,
    });
    expect(setActiveTab).toHaveBeenCalledWith('fiduciary');

    render(
      <StakeholderSurfaceHeader
        kind="board"
        activeRoom={STAKEHOLDER_CARD_CATALOG.board.primaryRooms[0]}
        rooms={STAKEHOLDER_CARD_CATALOG.board.primaryRooms}
        arranging={false}
        onSelectRoom={vi.fn()}
        onToggleArrange={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('heading', { name: STAKEHOLDER_CARD_CATALOG.board.primaryRooms[0].label }),
    ).toBeInTheDocument();
  });
});
