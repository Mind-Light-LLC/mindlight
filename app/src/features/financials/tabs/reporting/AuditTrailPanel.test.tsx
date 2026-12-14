import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { pickCalendarDate } from '@components/ui/pickCalendarDate';
import '../../__testutils__/mocks';

const list = vi.hoisted(() => vi.fn());
vi.mock('@api', async () => {
  const actual = await vi.importActual<typeof import('@api/domains/financeAudit')>(
    '@api/domains/financeAudit',
  );
  return { financeAuditApi: { list }, FINANCE_AUDITED_TABLES: actual.FINANCE_AUDITED_TABLES };
});
vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ team: [{ profile_id: 'u-1', full_name: 'Brandy Muniz' }] }),
}));

import AuditTrailPanel, { nameFromTeam } from './AuditTrailPanel';

const human = {
  id: 'r-1',
  created_at: '2026-09-11T20:00:00.000Z',
  user_id: 'u-1',
  nonprofit_id: 'org-a',
  action: 'vendor_invoices_update',
  status: 'completed',
  original_data: { amount: 1234 },
  proposed_data: { amount: 4321 },
  actor_kind: 'human',
  metadata: {
    source: 'finance-db-trigger',
    entity_type: 'vendor_invoices',
    entity_id: 'inv-1234567',
    changed_fields: ['amount'],
  },
};
const system = {
  ...human,
  id: 'r-2',
  user_id: null,
  actor_kind: 'system:finance',
  action: 'financial_transactions_insert',
  original_data: null,
  proposed_data: { amount: 99, description: 'Bank import' },
  metadata: {
    source: 'finance-db-trigger',
    entity_type: 'financial_transactions',
    entity_id: 'tx-1',
    changed_fields: [],
  },
};

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  list.mockResolvedValue({ data: [human, system], error: null });
});

describe('the audit trail on screen', () => {
  it('shows who changed what, by name when the team knows them, and system imports as such', async () => {
    render(<AuditTrailPanel nonprofitId="org-a" />);
    expect(await screen.findByText('Brandy Muniz')).toBeTruthy();
    expect(screen.getByText('System import')).toBeTruthy();
    expect(screen.getByText(/changed a record in Vendor invoices \(inv-1234\)/)).toBeTruthy();
    expect(screen.getByText(/: 1234 to 4321/)).toBeTruthy();
    expect(screen.getByText(/created a record in Transactions/)).toBeTruthy();
    expect(list).toHaveBeenCalledWith({ nonprofitId: 'org-a', table: null, from: null, to: null });
  });

  it('says honestly when nothing is recorded or the role cannot read receipts', async () => {
    list.mockResolvedValue({ data: [], error: null });
    render(<AuditTrailPanel nonprofitId="org-a" />);
    expect(await screen.findByText('No finance changes recorded')).toBeTruthy();
    expect(screen.getByText(/Organization admins can/)).toBeTruthy();
  });

  it('keeps a failed read distinct from an empty trail and retries on request', async () => {
    list.mockResolvedValueOnce({ data: null, error: new Error('permission denied') });
    render(<AuditTrailPanel nonprofitId="org-a" />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('No finance changes recorded')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('Brandy Muniz')).toBeTruthy();
  });

  it('narrows the read by date without a second table filter', async () => {
    render(<AuditTrailPanel nonprofitId="org-a" />);
    await screen.findByText('Brandy Muniz');
    pickCalendarDate(screen.getByLabelText(/^from$/i), '2026-09-01');
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({
        nonprofitId: 'org-a',
        table: null,
        from: '2026-09-01',
        to: null,
      }),
    );
  });
});

describe('nameFromTeam', () => {
  it('reads a name only where one is a string, by profile id or user id', () => {
    expect(nameFromTeam([{ profile_id: 'u-1', full_name: 'Brandy Muniz' }], 'u-1')).toBe(
      'Brandy Muniz',
    );
    expect(nameFromTeam([{ user_id: 'u-2', name: 'Sam' }], 'u-2')).toBe('Sam');
    expect(nameFromTeam([{ profile_id: 'u-3', full_name: 7 }], 'u-3')).toBeNull();
    expect(nameFromTeam(null, 'u-1')).toBeNull();
  });
});
