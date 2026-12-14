import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ConnectedOrganizationAccountsPanel,
  ConnectedPledgeScheduleSection,
} from './UniversalCrmPanels';

const apiMocks = vi.hoisted(() => ({
  listCrmOrganizations: vi.fn(),
  listCrmAffiliations: vi.fn(),
  listCrmPledgesWithInstallments: vi.fn(),
  recordCrmInstallmentPayment: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  listCrmOrganizations: apiMocks.listCrmOrganizations,
  listCrmAffiliations: apiMocks.listCrmAffiliations,
  listCrmPledgesWithInstallments: apiMocks.listCrmPledgesWithInstallments,
  recordCrmInstallmentPayment: apiMocks.recordCrmInstallmentPayment,
}));

describe('UniversalCrmPanels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.listCrmOrganizations.mockResolvedValue({ data: [], error: null });
    apiMocks.listCrmAffiliations.mockResolvedValue({ data: [], error: null });
    apiMocks.listCrmPledgesWithInstallments.mockResolvedValue({ data: [], error: null });
    apiMocks.recordCrmInstallmentPayment.mockResolvedValue({ error: null });
  });

  it('loads institutional accounts and affiliations for the nonprofit', async () => {
    apiMocks.listCrmOrganizations.mockResolvedValueOnce({
      data: [
        {
          id: 'org-1',
          nonprofit_id: 'np-1',
          name: 'Pacific Coast Foundation',
          organization_kind: 'foundation',
          ein: '94-1112222',
          website: null,
          email: null,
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
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
          deleted_at: null,
        },
      ],
      error: null,
    });

    render(<ConnectedOrganizationAccountsPanel nonprofitId="np-1" />);

    await waitFor(() => {
      expect(apiMocks.listCrmOrganizations).toHaveBeenCalledWith('np-1');
    });
    expect(await screen.findByText('Pacific Coast Foundation')).toBeInTheDocument();
  });

  it('loads pledge schedules and renders the empty state when none exist', async () => {
    render(<ConnectedPledgeScheduleSection nonprofitId="np-1" />);

    await waitFor(() => {
      expect(apiMocks.listCrmPledgesWithInstallments).toHaveBeenCalledWith('np-1');
    });
    expect(await screen.findByTestId('pledge-schedule-card')).toBeInTheDocument();
  });
});
