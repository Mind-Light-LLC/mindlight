import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  PhilConnectorReconciledReceipt,
  PhilConnectorSchemaView,
  normalizeDiscoveredSchema,
  resolveVaultConnectPresentation,
} from './philConnectorSchemaView';

const navMock = vi.fn();
vi.mock('../runtime/philUiActionBus', () => ({
  dispatchDashboardTabNavigation: (tab: string) => navMock(tab),
}));

describe('philConnectorSchemaView', () => {
  it('resolves OAuth, Plaid, Monday, Submittable, and portal presentation metadata', () => {
    const sf = resolveVaultConnectPresentation(
      {
        kind: 'platform_vault_login',
        providerKey: 'salesforce',
        providerName: 'Salesforce (NPSP)',
        domain: 'salesforce.com',
        syncSummary: null,
        authKind: 'oauth',
      },
      false,
    );
    expect(sf.auth).toBe('oauth');
    expect(sf.cta).toBe('Authorize Salesforce (NPSP)');
    expect(sf.badge).toBe('To Donors & Grants');
    expect(sf.destTab).toBe('donors');

    const plaid = resolveVaultConnectPresentation(
      {
        kind: 'platform_vault_login',
        providerKey: 'plaid',
        providerName: 'Plaid',
        domain: 'plaid.com',
        syncSummary: null,
        authKind: 'plaid_link',
      },
      false,
    );
    expect(plaid.auth).toBe('plaid');
    expect(plaid.cta).toBe('Connect bank account');
    expect(plaid.destTab).toBe('financials');

    const monday = resolveVaultConnectPresentation(
      {
        kind: 'platform_vault_login',
        providerKey: 'monday',
        providerName: 'Monday.com',
        domain: 'monday.com',
        syncSummary: null,
      },
      false,
    );
    expect(monday.isApiKey).toBe(true);
    expect(monday.cta).toBe('Connect Monday API key');
    expect(monday.destTab).toBe('grants');

    const saved = resolveVaultConnectPresentation(
      {
        kind: 'platform_vault_login',
        providerKey: 'submittable',
        providerName: 'Submittable',
        domain: 'submittable.com',
        syncSummary: null,
      },
      true,
    );
    expect(saved.cta).toBe('Update');
  });

  it('normalizes discovered schema responses and rejects empty or malformed payloads', () => {
    expect(normalizeDiscoveredSchema(null)).toBeNull();
    expect(
      normalizeDiscoveredSchema({ data: { mappings: [], totalSourceRecords: 100 } }),
    ).toBeNull();

    const parsed = normalizeDiscoveredSchema({
      data: {
        sourceTotals: { contacts: 62410, donations: 122102 },
        mappings: [
          {
            sourceField: 'Contact.Email',
            canonicalField: 'email',
            sample: 'elena@harbor.org',
            isCustom: false,
          },
          {
            sourceField: 'npsp__Primary_Affiliation__c',
            canonicalField: 'org_name',
            sample: 'Bay Area Youth Fund',
            isCustom: true,
          },
        ],
        customFieldsCount: 4,
      },
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.totalSourceRecords).toBe(184512);
    expect(parsed?.customFieldsCount).toBe(4);
    expect(parsed?.mappings).toHaveLength(2);
  });

  it('renders schema mapping preview, supports field editing, and passes exclusions on approve', () => {
    const onApprove = vi.fn();
    const schema = {
      totalSourceRecords: 14280,
      customFieldsCount: 3,
      mappings: [
        {
          id: 'name->title#0',
          sourceField: 'Board Item',
          targetField: 'Grant Title',
          sampleValue: 'Irvine Arts Renewal',
          entity: 'grant_application',
          isCustom: false,
        },
        {
          id: 'numbers_4->amount#1',
          sourceField: 'Award $ (numbers_4)',
          targetField: 'Grant Amount',
          sampleValue: '$75,000',
          entity: 'grant_application',
          isCustom: true,
        },
      ],
    };

    render(
      <PhilConnectorSchemaView
        schema={schema}
        allowApprove={true}
        submitting={false}
        onApprove={onApprove}
      />,
    );

    expect(screen.getByTestId('phil-connector-schema-view')).toBeTruthy();
    expect(screen.getByText(/14,280 RECORDS FOUND/)).toBeTruthy();
    expect(screen.getByText('+3 custom fields preserved on record')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Edit fields/i }));
    const amountCheckbox = screen.getByLabelText('Include Award $ (numbers_4)');
    fireEvent.click(amountCheckbox);

    const preserveCustom = screen.getByLabelText(/Preserve custom fields/i);
    fireEvent.click(preserveCustom);

    fireEvent.click(screen.getByRole('button', { name: /Approve & port 14,280 records/i }));
    expect(onApprove).toHaveBeenCalledWith({
      includeCustomFields: false,
      excludedFields: ['Award $ (numbers_4)'],
    });
  });

  it('renders reconciled receipt with control sum, quarantine count, and workspace navigation', () => {
    navMock.mockClear();
    render(
      <PhilConnectorReconciledReceipt
        data={{
          runId: 'sf_01J9K49999',
          slug: 'salesforce',
          sourceTotal: 184512,
          syncedTotal: 184510,
          reconciledAmount: 4218440,
          quarantinedCount: 2,
          destLabel: 'Donors & Grants',
          destTab: 'donors',
        }}
      />,
    );

    expect(screen.getByTestId('phil-connector-reconciled-stage')).toBeTruthy();
    expect(screen.getByText('[sync_run:sf_01J9K]')).toBeTruthy();
    expect(screen.getByText('184,512')).toBeTruthy();
    expect(screen.getByText('$4,218,440')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Open Donors & Grants/i }));
    expect(navMock).toHaveBeenCalledWith('donors');
  });
});
