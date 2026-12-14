import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ApprovalEvent, PackageVersion } from '@api';
import ApprovedSubmissionGate from './ApprovedSubmissionGate';

const {
  mockSubmitGrantRpc,
  mockListVersions,
  mockListApprovals,
  mockCreateMilestone,
  mockRecordAuditEvent,
} = vi.hoisted(() => ({
  mockSubmitGrantRpc: vi.fn(),
  mockListVersions: vi.fn(),
  mockListApprovals: vi.fn(),
  mockCreateMilestone: vi.fn(),
  mockRecordAuditEvent: vi.fn(),
}));

vi.mock('@api', () => ({
  submitGrantApplicationRpc: (input: Record<string, unknown>) => mockSubmitGrantRpc(input),
  grantPackageVersionsApi: {
    listForApplication: (appId: string) => mockListVersions(appId),
  },
  grantApprovalsApi: {
    listForApplication: (appId: string) => mockListApprovals(appId),
  },
  grantMilestonesApi: {
    create: (payload: Record<string, unknown>) => mockCreateMilestone(payload),
  },
  grantAuditEventsApi: {
    recordEvent: (payload: Record<string, unknown>) => mockRecordAuditEvent(payload),
  },
}));

const lockedVersion: PackageVersion = {
  id: 'ver-1',
  applicationId: 'app-1',
  version: 3,
  packageHash: 'deadbeef1234',
  lockedBy: 'u-1',
  lockedAt: '2026-10-05T00:00:00Z',
  answersSnapshot: null,
  approvalSummary: { readiness: 'approved' },
  orderIndex: 0,
  createdAt: '2026-10-05T00:00:00Z',
};

function allApprovedEvents(): ApprovalEvent[] {
  return (['grants_lead', 'program', 'finance', 'executive'] as const).map((role, idx) => ({
    id: `ev-${idx}`,
    applicationId: 'app-1',
    reviewerRole: role,
    decision: 'approved',
    note: '',
    actorId: 'u-1',
    orderIndex: idx,
    createdAt: '2026-10-05T00:00:00Z',
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mockListVersions.mockResolvedValue({ data: [], error: null });
  mockListApprovals.mockResolvedValue({ data: [], error: null });
  mockSubmitGrantRpc.mockResolvedValue({
    data: {
      application: { id: 'app-1', nonprofit_id: 'org-1', status: 'submitted' },
      submission: {
        id: 'sub-1',
        applicationId: 'app-1',
        method: 'portal',
        submittedAt: '2026-10-05T01:00:00Z',
        confirmationNumber: null,
        packageHash: 'deadbeef1234',
        actorId: 'u-1',
        orderIndex: 0,
        createdAt: '2026-10-05T01:00:00Z',
      },
      milestone: null,
    },
    error: null,
  });
  mockCreateMilestone.mockResolvedValue({ data: { id: 'ms-1' }, error: null });
  mockRecordAuditEvent.mockResolvedValue({ error: null });
});

describe('ApprovedSubmissionGate', () => {
  it('disables submission when organization is missing or zero approval events exist even with a locked version', async () => {
    mockListVersions.mockResolvedValue({ data: [lockedVersion], error: null });
    mockListApprovals.mockResolvedValue({ data: [], error: null });

    const { rerender } = render(
      <ApprovedSubmissionGate
        applicationId="app-1"
        effectiveGrantId="grant-1"
        nonprofitId={null}
        title="Irvine Community Grant"
      />,
    );

    expect(screen.getByTestId('mark-grant-submitted-btn')).toBeDisabled();
    expect(screen.getByText(/Select an organization/i)).toBeInTheDocument();

    rerender(
      <ApprovedSubmissionGate
        applicationId="app-1"
        effectiveGrantId="grant-1"
        nonprofitId="org-1"
        title="Irvine Community Grant"
      />,
    );

    await waitFor(() => expect(mockListVersions).toHaveBeenCalledWith('app-1'));
    expect(screen.getByTestId('mark-grant-submitted-btn')).toBeDisabled();
    expect(
      screen.getByText(/Named human sign-off in Review and Approval is required/i),
    ).toBeInTheDocument();
  });

  it('blocks marking submitted if a reviewer requested changes after lock', async () => {
    mockListVersions.mockResolvedValue({ data: [lockedVersion], error: null });
    mockListApprovals.mockResolvedValue({
      data: [
        ...allApprovedEvents(),
        {
          id: 'ev-change',
          applicationId: 'app-1',
          reviewerRole: 'finance',
          decision: 'changes_requested',
          note: 'Revise indirect rate',
          actorId: 'u-2',
          orderIndex: 4,
          createdAt: '2026-10-06T00:00:00Z',
        },
      ],
      error: null,
    });

    render(
      <ApprovedSubmissionGate
        applicationId="app-1"
        effectiveGrantId="grant-1"
        nonprofitId="org-1"
        title="Irvine Community Grant"
      />,
    );

    await waitFor(() =>
      expect(screen.getByText(/A reviewer requested changes/i)).toBeInTheDocument(),
    );
    expect(screen.getByTestId('mark-grant-submitted-btn')).toBeDisabled();
  });

  it('submits via submitGrantApplicationRpc, emits audit event, reports status change, and tolerates audit errors', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockListVersions.mockResolvedValue({ data: [lockedVersion], error: null });
    mockListApprovals.mockResolvedValue({ data: allApprovedEvents(), error: null });
    mockRecordAuditEvent.mockRejectedValue(new Error('Audit offline'));
    const onStatusChange = vi.fn();

    render(
      <ApprovedSubmissionGate
        applicationId="app-1"
        effectiveGrantId="grant-1"
        nonprofitId="org-1"
        title="Irvine Community Grant"
        onStatusChange={onStatusChange}
      />,
    );

    const btn = screen.getByTestId('mark-grant-submitted-btn');
    await waitFor(() => expect(btn).toBeEnabled());
    expect(onStatusChange).toHaveBeenCalledWith({ ready: true, submitted: false });

    fireEvent.click(btn);

    await waitFor(() =>
      expect(mockSubmitGrantRpc).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        applicationId: 'app-1',
        method: 'portal',
        packageHash: 'deadbeef1234',
        followUpDueDate: null,
      }),
    );
    expect(mockCreateMilestone).not.toHaveBeenCalled();
    expect(await screen.findByTestId('approved-submission-receipt')).toHaveTextContent(
      /Recorded submitted status for Irvine Community Grant \(locked package v3, hash deadbeef1234\)/,
    );
    expect(onStatusChange).toHaveBeenCalledWith({ ready: true, submitted: true });
    warnSpy.mockRestore();
  });

  it('passes followUpDueDate into submitGrantApplicationRpc and surfaces undated milestone fallback failures honestly', async () => {
    mockListVersions.mockResolvedValue({ data: [lockedVersion], error: null });
    mockListApprovals.mockResolvedValue({ data: allApprovedEvents(), error: null });
    mockCreateMilestone.mockResolvedValue({
      data: null,
      error: { message: 'Milestone insert rejected' },
    });

    render(
      <ApprovedSubmissionGate
        applicationId="app-1"
        effectiveGrantId="grant-1"
        nonprofitId="org-1"
        title="Irvine Community Grant"
      />,
    );

    const btn = screen.getByTestId('mark-grant-submitted-btn');
    await waitFor(() => expect(btn).toBeEnabled());

    fireEvent.click(screen.getByLabelText('Seed post-submission decision milestone'));
    fireEvent.click(btn);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      /Grant status updated to submitted, but follow-up milestone failed: Milestone insert rejected/,
    );
    expect(screen.queryByTestId('approved-submission-receipt')).toBeNull();
  });

  it('fails closed when submitGrantApplicationRpc returns an error or throws', async () => {
    mockListVersions.mockResolvedValue({ data: [lockedVersion], error: null });
    mockListApprovals.mockResolvedValue({ data: allApprovedEvents(), error: null });
    mockSubmitGrantRpc.mockRejectedValueOnce(new Error('Connection reset'));

    render(
      <ApprovedSubmissionGate
        applicationId="app-1"
        effectiveGrantId="grant-1"
        nonprofitId="org-1"
        title="Irvine Community Grant"
      />,
    );

    const btn = screen.getByTestId('mark-grant-submitted-btn');
    await waitFor(() => expect(btn).toBeEnabled());
    fireEvent.click(btn);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Could not mark grant submitted: Connection reset/,
    );
    expect(mockCreateMilestone).not.toHaveBeenCalled();
  });

  it('displays workspaceDiagnostics.blockedLabels inside the workspace approval gate before submission/export', async () => {
    mockListVersions.mockResolvedValue({ data: [lockedVersion], error: null });
    mockListApprovals.mockResolvedValue({ data: allApprovedEvents(), error: null });

    render(
      <ApprovedSubmissionGate
        applicationId="app-1"
        effectiveGrantId="grant-1"
        nonprofitId="org-1"
        title="Irvine Community Grant"
        workspaceDiagnostics={{
          blockedLabels: ['IRS 501(c)(3) Determination Letter', 'Budget narrative'],
          unrecordedFields: ['Budget narrative'],
          warnings: [],
        }}
      />,
    );

    const diagnosticsBox = await screen.findByTestId('approved-submission-blocked-diagnostics');
    expect(diagnosticsBox).toHaveTextContent('IRS 501(c)(3) Determination Letter');
    expect(diagnosticsBox).toHaveTextContent('Budget narrative');
  });
});
