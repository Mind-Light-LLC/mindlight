// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CrmAffiliationRow, CrmOrganizationRow } from '@api/domains/donors/crmUniversalApi';
import { CrmOrganizationAccountsPanel } from './CrmOrganizationAccountsPanel';

afterEach(cleanup);

const SAMPLE_ORGS: CrmOrganizationRow[] = [
  {
    id: 'org-1',
    nonprofit_id: 'np-1',
    name: 'Redwood Civic Foundation',
    organization_kind: 'foundation',
    ein: '94-7654321',
    website: null,
    email: 'grants@redwood.org',
    phone: null,
    address_line1: null,
    address_line2: null,
    address_city: 'Oakland',
    address_state: 'CA',
    address_zip: null,
    address_country: null,
    parent_organization_id: null,
    linked_principal_id: null,
    connector_id: null,
    last_sync_run_id: null,
    external_id: null,
    tags: [],
    notes_summary: null,
    metadata: {},
    created_by: null,
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    deleted_at: null,
  },
  {
    id: 'org-2',
    nonprofit_id: 'np-1',
    name: 'Bay Harbor Tech Corp',
    organization_kind: 'corporation',
    ein: null,
    website: null,
    email: null,
    phone: null,
    address_line1: null,
    address_line2: null,
    address_city: null,
    address_state: null,
    address_zip: null,
    address_country: null,
    parent_organization_id: null,
    linked_principal_id: null,
    connector_id: null,
    last_sync_run_id: null,
    external_id: null,
    tags: [],
    notes_summary: null,
    metadata: {},
    created_by: null,
    created_at: '2026-05-02T00:00:00Z',
    updated_at: '2026-05-02T00:00:00Z',
    deleted_at: null,
  },
];

const SAMPLE_AFFILIATIONS: CrmAffiliationRow[] = [
  {
    id: 'aff-1',
    nonprofit_id: 'np-1',
    crm_contact_id: 'contact-1',
    crm_organization_id: 'org-1',
    role_title: 'Senior Program Officer',
    affiliation_kind: 'program_officer',
    is_primary: true,
    status: 'active',
    start_date: '2025-01-01',
    end_date: null,
    notes: null,
    created_by: null,
    created_at: '2026-05-01T00:00:00Z',
    updated_at: '2026-05-01T00:00:00Z',
    deleted_at: null,
  },
];

describe('CrmOrganizationAccountsPanel', () => {
  it('renders loading, error, and empty states distinctly', () => {
    const { rerender } = render(<CrmOrganizationAccountsPanel organizations={[]} loading />);
    expect(screen.getByLabelText('Loading institutional accounts')).toBeTruthy();

    const retry = vi.fn();
    rerender(
      <CrmOrganizationAccountsPanel organizations={[]} error="Database timeout" onRetry={retry} />,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);

    rerender(<CrmOrganizationAccountsPanel organizations={[]} />);
    expect(screen.getByText('No institutional accounts yet')).toBeTruthy();
  });

  it('shows honest Not recorded nulls, filters by kind, and reveals affiliations on click', () => {
    render(
      <CrmOrganizationAccountsPanel
        organizations={SAMPLE_ORGS}
        affiliations={SAMPLE_AFFILIATIONS}
      />,
    );

    expect(screen.getByText('Redwood Civic Foundation')).toBeTruthy();
    expect(screen.getByText('EIN: Not recorded')).toBeTruthy();
    expect(screen.getByText('Location: Not recorded')).toBeTruthy();

    fireEvent.click(screen.getByTestId('crm-org-row-org-1'));
    expect(screen.getByTestId('crm-org-detail')).toBeTruthy();
    expect(screen.getByText('Senior Program Officer')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Corporations' }));
    expect(screen.queryByTestId('crm-org-row-org-1')).toBeNull();
    expect(screen.getByTestId('crm-org-row-org-2')).toBeTruthy();
  });
});
