import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  SharedFunderDataRoomPanel,
  type DataRoomAccessSettings,
  type DataRoomRequesterItem,
} from './SharedFunderDataRoomPanel';

const DEFAULT_SETTINGS: DataRoomAccessSettings = {
  publicProfileEnabled: true,
  standardDataRoomEnabled: true,
  autoApproveVerifiedFunders: false,
};

const SAMPLE_REQUESTS: DataRoomRequesterItem[] = [
  {
    id: 'req-1',
    requesterName: 'Sierra Valley Foundation',
    requesterKind: 'foundation',
    verified: true,
    requestedTier: 'tier_2_standard',
    status: 'pending',
    requestedAtLabel: 'Requested today',
  },
  {
    id: 'req-2',
    requesterName: 'Golden State Giving Fund',
    requesterKind: 'foundation',
    verified: true,
    requestedTier: 'tier_3_grant_addon',
    status: 'approved',
    grantName: '2026 Youth Literacy Grant',
    requestedAtLabel: 'Approved 2 days ago',
  },
];

describe('SharedFunderDataRoomPanel', () => {
  it('renders 3 tiers, confidentiality notice, toggles, and approve/revoke actions', () => {
    const onUpdateSettings = vi.fn();
    const onApproveRequest = vi.fn();
    const onRevokeRequest = vi.fn();

    render(
      <SharedFunderDataRoomPanel
        organizationName="Mind Light Test Nonprofit"
        settings={DEFAULT_SETTINGS}
        requests={SAMPLE_REQUESTS}
        onUpdateSettings={onUpdateSettings}
        onApproveRequest={onApproveRequest}
        onRevokeRequest={onRevokeRequest}
      />,
    );

    expect(screen.getByText('Public Profile')).toBeTruthy();
    expect(screen.getAllByText('Standard Funder Data Room').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Grant Add-ons')).toBeTruthy();
    expect(
      screen.getByText(/Survivor records and individual donor PII are never shared/i),
    ).toBeTruthy();

    fireEvent.click(screen.getByLabelText(/Auto-approve verified funders/i));
    expect(onUpdateSettings).toHaveBeenCalledWith({
      publicProfileEnabled: true,
      standardDataRoomEnabled: true,
      autoApproveVerifiedFunders: true,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onApproveRequest).toHaveBeenCalledWith('req-1');

    const revokeButtons = screen.getAllByRole('button', { name: 'Revoke' });
    fireEvent.click(revokeButtons[1]);
    expect(onRevokeRequest).toHaveBeenCalledWith('req-2');
  });

  it('renders empty state and error alert when no requests exist', () => {
    render(
      <SharedFunderDataRoomPanel
        organizationName="Mind Light Test Nonprofit"
        settings={DEFAULT_SETTINGS}
        requests={[]}
        errorMessage="Unable to save access controls."
        onUpdateSettings={vi.fn()}
        onApproveRequest={vi.fn()}
        onRevokeRequest={vi.fn()}
      />,
    );

    expect(screen.getByText('No funder requests yet.')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Unable to save access controls.');
  });
});
