import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhoneQuestionnaireDispatchCard } from './PhoneQuestionnaireDispatchCard';
import { classifyOrgRolloutRing, resolveOrgFeatureFlagsForRing } from '@features/feature-flags';

const mockGetStatus = vi.fn();
const mockStageDispatch = vi.fn();
const mockApproveAndSend = vi.fn();

vi.mock('@api', () => ({
  phoneQuestionnairesApi: {
    getStatus: (...args: unknown[]) => mockGetStatus(...args),
    stageDispatch: (...args: unknown[]) => mockStageDispatch(...args),
    approveAndSend: (...args: unknown[]) => mockApproveAndSend(...args),
  },
}));

describe('PhoneQuestionnaireDispatchCard & ring_2 rollout flag', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enables forms.phone_questionnaire in ring_0 and ring_2 orgs while honoring an enabled = false kill switch', () => {
    const ring0Flags = resolveOrgFeatureFlagsForRing(
      [],
      classifyOrgRolloutRing('mind-light-test-nonprofit'),
    );
    const ring2Flags = resolveOrgFeatureFlagsForRing(
      [],
      classifyOrgRolloutRing('customer-community-pantry'),
    );
    const killedFlags = resolveOrgFeatureFlagsForRing(
      [{ flag_key: 'forms.phone_questionnaire', enabled: false }],
      classifyOrgRolloutRing('customer-community-pantry'),
    );
    expect(ring0Flags['forms.phone_questionnaire']).toBe(true);
    expect(ring2Flags['forms.phone_questionnaire']).toBe(true);
    expect(killedFlags['forms.phone_questionnaire']).toBe(false);
  });

  it('renders empty state, stages a cohort questionnaire, and approves Question 1 dispatch', async () => {
    mockGetStatus
      .mockResolvedValueOnce({
        data: {
          ok: true,
          canApprove: true,
          audience: 'volunteers',
          addressableCount: 6,
          skippedSuppressed: 1,
          forms: [],
          workItems: [],
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          ok: true,
          canApprove: true,
          audience: 'volunteers',
          addressableCount: 6,
          skippedSuppressed: 1,
          forms: [
            {
              id: 'f-1',
              title: 'Volunteer Check-In Questionnaire',
              questionCount: 3,
              isActive: true,
              responseCount: 0,
            },
          ],
          workItems: [
            {
              id: 'wi-1',
              title: 'Send "Volunteer Check-In Questionnaire" (3 questions) to 6 volunteers',
              status: 'pending_approval',
              created_at: '2026-12-06T20:00:00Z',
            },
          ],
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          ok: true,
          canApprove: true,
          audience: 'volunteers',
          addressableCount: 6,
          skippedSuppressed: 1,
          forms: [],
          workItems: [
            {
              id: 'wi-1',
              title: 'Send "Volunteer Check-In Questionnaire" (3 questions) to 6 volunteers',
              status: 'executed',
              resolution_note: 'Sent Question 1: 4 iMessage, 2 SMS, 1 opted-out skipped, 0 failed.',
              created_at: '2026-12-06T20:00:00Z',
            },
          ],
        },
        error: null,
      });

    mockStageDispatch.mockResolvedValueOnce({
      data: {
        ok: true,
        status: 200,
        workItemId: 'wi-1',
        formTitle: 'Volunteer Check-In Questionnaire',
        recipientCount: 6,
      },
      error: null,
    });

    mockApproveAndSend.mockResolvedValueOnce({
      data: {
        ok: true,
        status: 200,
        workItemId: 'wi-1',
        sentImessage: 4,
        sentSms: 2,
      },
      error: null,
    });

    render(<PhoneQuestionnaireDispatchCard nonprofitId="mind-light-test-nonprofit" />);

    expect(await screen.findByText('6 opted-in volunteers reachable')).toBeTruthy();
    expect(screen.getByText('No phone questionnaire dispatches staged yet.')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: /Stage Cohort Questionnaire for Approval/i }),
    );

    expect(
      await screen.findByText(/Staged "Volunteer Check-In Questionnaire" for 6 volunteers/i),
    ).toBeTruthy();

    const approveBtn = await screen.findByRole('button', { name: /Approve & Send Q1/i });
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(screen.getByText(/Sent Question 1: 4 over iMessage, 2 over SMS/i)).toBeTruthy();
    });
  });

  it('renders an alert banner when status fetch fails', async () => {
    mockGetStatus.mockResolvedValueOnce({
      data: null,
      error: new Error('Network offline'),
    });

    render(<PhoneQuestionnaireDispatchCard nonprofitId="mind-light-test-nonprofit" />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Network offline');
  });
});
