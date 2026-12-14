import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import PendingWorkList from './PendingWorkList';

const { listMock, thankMock, confirmMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  thankMock: vi.fn(),
  confirmMock: vi.fn(),
}));

vi.mock('@api', () => ({
  outboundApprovalApi: {
    listPendingWork: listMock,
    stageThankYou: thankMock,
    stageVolunteerConfirmation: confirmMock,
  },
}));

const GIFT = {
  donationId: 'don-1',
  donorName: 'Samira Okonkwo',
  amount: 250,
  currency: 'USD',
  giftDate: '2026-08-01T00:00:00Z',
};

const SIGNUP = {
  signupId: 'sig-1',
  volunteerName: 'Pat Rivera',
  opportunityTitle: 'Saturday food distribution',
  startDate: '2026-08-22T15:00:00Z',
};

describe('PendingWorkList', () => {
  beforeEach(() => {
    listMock.mockReset();
    thankMock.mockReset();
    confirmMock.mockReset();
  });

  it('lists unthanked gifts with donor and amount', async () => {
    listMock.mockResolvedValue({ data: { gifts: [GIFT], signups: [] }, error: null });

    render(<PendingWorkList nonprofitId="org-1" onStaged={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('pending-gift-don-1')).toBeTruthy());
    expect(screen.getByText('Samira Okonkwo, $250.00')).toBeTruthy();
    expect(listMock).toHaveBeenCalledWith('org-1');
  });

  it('drafting a thank-you stages it and refreshes both lists', async () => {
    listMock.mockResolvedValue({ data: { gifts: [GIFT], signups: [] }, error: null });
    thankMock.mockResolvedValue({ data: { message: {} }, error: null });
    const onStaged = vi.fn();

    render(<PendingWorkList nonprofitId="org-1" onStaged={onStaged} />);
    await waitFor(() => expect(screen.getByTestId('pending-gift-don-1')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Draft thank-you' }));

    await waitFor(() => expect(onStaged).toHaveBeenCalled());
    expect(thankMock).toHaveBeenCalledWith({ nonprofitId: 'org-1', donationId: 'don-1' });
    expect(listMock).toHaveBeenCalledTimes(2);
  });

  it('lists unconfirmed signups and stages a confirmation', async () => {
    listMock.mockResolvedValue({ data: { gifts: [], signups: [SIGNUP] }, error: null });
    confirmMock.mockResolvedValue({ data: { message: {} }, error: null });

    render(<PendingWorkList nonprofitId="org-1" onStaged={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('pending-signup-sig-1')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Draft confirmation' }));

    await waitFor(() =>
      expect(confirmMock).toHaveBeenCalledWith({ nonprofitId: 'org-1', signupId: 'sig-1' }),
    );
  });

  it('renders nothing when nothing is owed a note', async () => {
    listMock.mockResolvedValue({ data: { gifts: [], signups: [] }, error: null });

    const { container } = render(<PendingWorkList nonprofitId="org-1" onStaged={vi.fn()} />);

    await waitFor(() => expect(listMock).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('surfaces a staging failure instead of implying the draft exists', async () => {
    listMock.mockResolvedValue({ data: { gifts: [GIFT], signups: [] }, error: null });
    thankMock.mockResolvedValue({ data: null, error: 'Approval authority required.' });
    const onStaged = vi.fn();

    render(<PendingWorkList nonprofitId="org-1" onStaged={onStaged} />);
    await waitFor(() => expect(screen.getByTestId('pending-gift-don-1')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Draft thank-you' }));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBeTruthy());
    expect(onStaged).not.toHaveBeenCalled();
  });
});
