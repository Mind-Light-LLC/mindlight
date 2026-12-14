import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  StakeholderPhilActionHost,
  openPhilActionReview,
  openPhilCitation,
  openPhilCsvMapper,
  openVolunteerWaiver,
  type StagedActionEnvelope,
} from '@features/phil';

const SAMPLE_ENVELOPE: StagedActionEnvelope = {
  id: 'act-hold-1',
  actionKind: 'board_allocation',
  title: 'Approve shift hold + $2,500 match',
  subtitle: 'Corporate CSR clearinghouse approval',
  beforeDiff: [{ label: 'Status', value: 'staged' }],
  afterDiff: [{ label: 'Status', value: 'approved ($2,500 released)' }],
  recordUpdatedAtIso: '2026-12-05T18:00:00.000Z',
  stagedAtIso: '2026-12-05T18:01:00.000Z',
  undoWindowSeconds: 30,
  citations: ['team_volunteer_shift_holds:hold-1'],
};

describe('StakeholderPhilActionHost', () => {
  it('opens PhilCitationDrawer and closes cleanly', async () => {
    render(<StakeholderPhilActionHost />);
    act(() => {
      openPhilCitation(
        'corporate_csr_policies:pol-7',
        'corporate_csr_policies',
        [{ label: 'Annual Pool', value: '$250,000' }],
        '2026-12-05T18:00:00.000Z',
      );
    });
    expect(await screen.findByTestId('phil-citation-drawer')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('phil-citation-drawer')).toBeNull());
  });

  it('enforces stale guard in PhilActionReviewModal, refreshes diff, approves hold, and mounts undo toast', async () => {
    const approveTeamVolunteerShiftHold = vi.fn().mockResolvedValue({
      data: { id: 'hold-1', status: 'approved' },
      error: null,
    });
    const onUndo = vi.fn();

    render(
      <StakeholderPhilActionHost
        clearinghouse={{
          approveTeamVolunteerShiftHold,
          activateBeneficiaryPassAllowance: vi.fn(),
        }}
      />,
    );

    act(() => {
      openPhilActionReview({
        envelope: SAMPLE_ENVELOPE,
        latestRecordUpdatedAtIso: '2026-12-05T18:10:00.000Z',
        target: { kind: 'approve_shift_hold', holdId: 'hold-1', ab488Verified: true },
        undoSummary: 'Shift hold + $2,500 match approved',
        onUndo,
        onRefreshDiff: () => '2026-12-05T18:10:00.000Z',
      });
    });

    expect(await screen.findByTestId('phil-stale-banner')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Diff' }));
    await waitFor(() => expect(screen.queryByTestId('phil-stale-banner')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(approveTeamVolunteerShiftHold).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('phil-undo-toast')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('mounts PhilVolunteerWaiverModal and PhilCsvMappingModal wired to stakeholderWorkspacesApi', async () => {
    const insertStoreRow = vi.fn().mockResolvedValue({ id: 'row-1' });
    const importCsvStoreRows = vi.fn().mockResolvedValue({
      insertedCount: 2,
      skippedRowCount: 0,
      truncated: false,
      columns: [],
      provenanceTag: 'csv:donors.csv@2026-12-05T18:00:00.000Z',
    });

    render(
      <StakeholderPhilActionHost
        workspaceScopeId="scope-np-1"
        workspaces={{ insertStoreRow, importCsvStoreRows }}
      />,
    );

    act(() => {
      openVolunteerWaiver({ shiftId: 'shift-1', orgName: 'Oak Street', workspaceId: 'ws-vol-1' });
    });
    expect(await screen.findByText('Volunteer waiver and onboarding')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Emergency contact name'), {
      target: { value: 'Priya Patel' },
    });
    fireEvent.change(screen.getByLabelText('Emergency contact phone'), {
      target: { value: '510-555-0199' },
    });
    fireEvent.change(screen.getByLabelText('Electronic signature (type your full name)'), {
      target: { value: 'Maya Desai' },
    });
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Sign and Submit' }));
    await waitFor(() => expect(insertStoreRow).toHaveBeenCalledTimes(1));

    act(() => {
      openPhilCsvMapper({
        fileName: 'donors.csv',
        domain: 'donors',
        csvText: 'Full Name\nAlex Rivera',
        initialMapping: { 'Full Name': 'constituent.full_name' },
        workspace: { id: 'ws-store-1', workspaceScopeId: 'scope-np-1' },
      });
    });
    expect(await screen.findByTestId('phil-csv-mapping-modal')).toBeTruthy();
    fireEvent.click(screen.getByTestId('phil-csv-confirm'));
    await waitFor(() => expect(importCsvStoreRows).toHaveBeenCalledTimes(1));
  });
});
