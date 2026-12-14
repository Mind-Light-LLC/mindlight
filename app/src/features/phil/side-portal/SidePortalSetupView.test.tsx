import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceDataProvider } from '@contexts/WorkspaceDataContext';
import { SidePortalSetupView } from './SidePortalSetupView';

const addGoalMock = vi.hoisted(() => vi.fn().mockResolvedValue({ id: 'g-1' }));
const executeMock = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ success: true, data: {}, message: 'Setup staged.' }),
);

vi.mock('@hooks/useGoals', () => ({
  useGoals: () => ({
    goals: [{ id: 'g-0', current_amount: 50000 }],
    loading: false,
    error: null,
    addGoal: addGoalMock,
  }),
}));

vi.mock('@api', () => ({
  assistantActions: { execute: executeMock },
}));

describe('SidePortalSetupView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    executeMock.mockResolvedValue({ success: true, data: {}, message: 'Setup staged.' });
  });

  it('updates preview choices and stages campaign and goal setups with realistic org-proportional figures', async () => {
    const { rerender } = render(
      <SidePortalSetupView
        kind="campaign"
        nonprofitId="np-1"
        activeScreenTab="donors"
        user={{ id: 'u-1', name: 'Dishant' }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '$50,000' }));
    expect(screen.getByText(/Thermometer Goal: \$50,000/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('side-portal-confirm-action'));
    await waitFor(() => {
      expect(executeMock).toHaveBeenCalledWith(
        'campaign-create',
        expect.objectContaining({ campaignGoal: '$50,000' }),
        'np-1',
        expect.objectContaining({ userId: 'u-1' }),
      );
    });

    rerender(
      <SidePortalSetupView
        kind="goal"
        nonprofitId="np-1"
        activeScreenTab="finances"
        user={{ id: 'u-1', name: 'Dishant' }}
      />,
    );
    fireEvent.change(screen.getByPlaceholderText('Workspace Goal Setup'), {
      target: { value: 'FY27 Operating Reserve' },
    });
    fireEvent.click(screen.getByTestId('side-portal-confirm-action'));
    await waitFor(() => {
      expect(addGoalMock).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'FY27 Operating Reserve',
          current_amount: 50000,
        }),
      );
    });
    expect(await screen.findByTestId('side-portal-receipt')).toHaveTextContent(
      /Goal confirmed by Dishant/i,
    );
  });

  it('derives real donor recipients and stages 1:1 directed mailer-send emails from WorkspaceData', async () => {
    const onOpenLiveDraft = vi.fn();
    render(
      <WorkspaceDataProvider
        nonprofit={{
          id: 'np-apcc',
          name: 'All Peoples Community Center',
          annual_budget: 850000,
        }}
        user={{ id: 'u-brandy', email: 'brandy@allpeoplescc.org' }}
        profile={{ full_name: 'Brandy Muniz', role: 'executive_director' }}
        team={[
          {
            profile_id: 'u-brandy',
            full_name: 'Brandy Muniz',
            role: 'executive_director',
            title: 'Executive Director',
          },
        ]}
        events={[]}
        donations={[
          {
            id: 'don-1',
            donor_name: 'Maya Lin',
            donor_email: 'maya@example.org',
            amount: 1200,
            campaign: 'Youth Tutoring Fund',
          },
          {
            id: 'don-2',
            donor_name: 'Maya Lin',
            donor_email: 'maya@example.org',
            amount: 600,
            campaign: 'Youth Tutoring Fund',
          },
          {
            id: 'don-3',
            donor_name: 'Elena Morales',
            donor_email: 'elena@example.org',
            amount: 450,
          },
        ]}
        volunteers={[]}
        invitations={[]}
        rsvps={[]}
        tickets={[]}
        refresh={vi.fn()}
      >
        <SidePortalSetupView
          kind="donor_email"
          nonprofitId="np-apcc"
          activeScreenTab="donors"
          user={{ id: 'u-brandy', name: 'Brandy Muniz' }}
          onOpenLiveDraft={onOpenLiveDraft}
        />
      </WorkspaceDataProvider>,
    );

    expect(screen.getByText(/Personal Stewardship Note to Maya Lin/i)).toBeInTheDocument();
    expect(screen.getByText(/\$1,800 across 2 gift\(s\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('side-portal-open-live-donor-draft'));
    expect(onOpenLiveDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'stewardship_note',
        donorName: 'Maya Lin',
        donorEmail: 'maya@example.org',
        subject: 'Thank you from All Peoples Community Center',
      }),
    );
    expect(onOpenLiveDraft.mock.calls[0]?.[0]?.initialBody).toContain('Dear Maya,');
    expect(onOpenLiveDraft.mock.calls[0]?.[0]?.initialBody).toContain(
      'Executive Director, All Peoples Community Center',
    );

    fireEvent.click(screen.getByTestId('side-portal-confirm-action'));
    await waitFor(() => {
      expect(executeMock).toHaveBeenCalledWith(
        'mailer-send',
        expect.objectContaining({
          subject: 'Thank you from All Peoples Community Center',
          messages: [
            expect.objectContaining({
              to: 'maya@example.org',
              name: 'Maya Lin',
            }),
          ],
        }),
        'np-apcc',
        expect.objectContaining({
          userId: 'u-brandy',
          userName: 'Brandy Muniz',
          assistantKey: 'mailer',
        }),
      );
    });
  });

  it('surfaces staging errors cleanly when assistantActions fails', async () => {
    executeMock.mockResolvedValueOnce({
      success: false,
      data: null,
      message: 'Approval queue rejected draft.',
    });
    render(
      <SidePortalSetupView
        kind="donor_email"
        nonprofitId="np-1"
        activeScreenTab="donors"
        user={{ id: 'u-1', name: 'Dishant' }}
      />,
    );

    fireEvent.click(screen.getByTestId('side-portal-confirm-action'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Approval queue rejected draft.');
  });
});
