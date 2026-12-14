// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CrmMergeAuditRow } from '@api/domains/donors/crmUniversalApi';
import { DonorDuplicateMergeQueue, type DuplicateMergeCandidate } from './DonorDuplicateMergeQueue';

afterEach(cleanup);

const CANDIDATES: DuplicateMergeCandidate[] = [
  {
    id: 'pair-1',
    entityKind: 'contact',
    confidenceScore: 0.94,
    matchReasons: ['Same email', 'Similar name'],
    survivor: {
      id: 'c-1',
      displayName: 'Elena Rostova',
      email: 'elena@example.org',
      phone: null,
      cityState: 'San Francisco, CA',
      recordSource: 'crm_contacts',
    },
    duplicate: {
      id: 'c-2',
      displayName: 'E. Rostova',
      email: 'elena@example.org',
      phone: '415-555-0102',
      cityState: null,
      recordSource: 'crm_contacts',
    },
  },
  {
    id: 'pair-blocked-beneficiary',
    entityKind: 'contact',
    confidenceScore: 0.99,
    matchReasons: ['Same name'],
    survivor: {
      id: 'p-1',
      displayName: 'Protected Beneficiary',
      recordSource: 'people',
      isBeneficiary: true,
    },
    duplicate: {
      id: 'p-2',
      displayName: 'Protected Beneficiary',
      recordSource: 'people',
      isBeneficiary: true,
    },
  },
];

const AUDIT_HISTORY: CrmMergeAuditRow[] = [
  {
    id: 'audit-1',
    nonprofit_id: 'np-1',
    entity_kind: 'contact',
    survivor_contact_id: 'c-10',
    merged_contact_id: 'c-11',
    survivor_organization_id: null,
    merged_organization_id: null,
    merge_reason: 'Confirmed same mailing address',
    field_resolutions: { email: 'survivor' },
    reassigned_counts: { donations: 2 },
    merged_snapshot: { display_name: 'Marcus Chen (duplicate)' },
    merged_by: 'user-1',
    merged_at: '2026-06-01T10:00:00Z',
    created_at: '2026-06-01T10:00:00Z',
    updated_at: '2026-06-01T10:00:00Z',
    deleted_at: null,
  },
];

describe('DonorDuplicateMergeQueue', () => {
  it('excludes beneficiary people records, gates merge behind review modal, and supports 1-click undo', async () => {
    const onApproveMerge = vi.fn().mockResolvedValue(undefined);
    const onReverseMerge = vi.fn().mockResolvedValue(undefined);

    render(
      <DonorDuplicateMergeQueue
        candidates={CANDIDATES}
        auditHistory={AUDIT_HISTORY}
        onApproveMerge={onApproveMerge}
        onReverseMerge={onReverseMerge}
      />,
    );

    expect(screen.queryByTestId('duplicate-pair-pair-blocked-beneficiary')).toBeNull();
    expect(screen.getByTestId('duplicate-pair-pair-1')).toBeTruthy();
    expect(screen.getByText('94% match')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Review and merge' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getAllByText('Not recorded').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByTestId('confirm-merge-button'));
    await waitFor(() => {
      expect(onApproveMerge).toHaveBeenCalledWith(CANDIDATES[0], 'Same email, Similar name');
    });

    fireEvent.click(screen.getByTestId('undo-merge-audit-1'));
    await waitFor(() => {
      expect(onReverseMerge).toHaveBeenCalledWith(AUDIT_HISTORY[0]);
    });
  });
});
