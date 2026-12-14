import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveRoomLayout } from '@api';
import { StakeholderPublishGridModal } from './StakeholderPublishGridModal';

const toastMock = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
};

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMock,
}));

describe('StakeholderPublishGridModal', () => {
  it('relays room grids to partner workspaces and enforces Human-Only attestation before site publication', () => {
    const room = STAKEHOLDER_CARD_CATALOG.nonprofit.primaryRooms[1];
    const cards = resolveRoomLayout(room, []);
    const onPublished = vi.fn();
    const onClose = vi.fn();

    render(
      <StakeholderPublishGridModal
        isOpen
        kind="nonprofit"
        orgName="Alameda Community Hub"
        room={room}
        cards={cards}
        onClose={onClose}
        onPublished={onPublished}
      />,
    );

    const publishBtn = screen.getByTestId('confirm-publish-site-grid-btn');
    expect(publishBtn).toBeDisabled();

    fireEvent.click(screen.getByTestId('publish-grid-human-attest-checkbox'));
    expect(publishBtn).not.toBeDisabled();

    fireEvent.click(publishBtn);
    expect(onPublished).toHaveBeenCalledWith(
      expect.stringContaining('https://mindlight.studio/org/alameda-community-hub/financials'),
    );
    expect(toastMock.success).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});
