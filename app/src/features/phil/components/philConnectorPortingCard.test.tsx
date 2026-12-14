import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PhilVaultLoginCard } from './PhilVaultLoginCard';
import {
  PHIL_CONNECT_CONFIRMED_EVENT,
  PHIL_MINIMIZE_TO_CAPSULE_EVENT,
} from './philConnectorPortingCard';
import { PHIL_UI_ACTION_EVENT } from '../runtime/philUiActionBus';

const {
  connectProviderMock,
  syncConnectorMock,
  discoverConnectorSchemaMock,
  getConnectorStatusMock,
} = vi.hoisted(() => ({
  connectProviderMock: vi.fn(),
  syncConnectorMock: vi.fn(),
  discoverConnectorSchemaMock: vi.fn(),
  getConnectorStatusMock: vi.fn(),
}));

vi.mock('@api', () => ({
  integrationsApi: {
    connectProvider: connectProviderMock,
    syncConnector: syncConnectorMock,
    discoverConnectorSchema: discoverConnectorSchemaMock,
    getConnectorStatus: getConnectorStatusMock,
  },
}));

describe('4-stage Phil connector porting flow (connect -> map -> porting -> reconciled)', () => {
  beforeEach(() => {
    connectProviderMock.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    syncConnectorMock.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    discoverConnectorSchemaMock.mockReset();
    getConnectorStatusMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('progresses from connect -> schema map -> live 2.5s porting checkpoints -> reconciled receipt', async () => {
    discoverConnectorSchemaMock.mockResolvedValue({
      data: {
        totalSourceRecords: 1420,
        customFieldsCount: 6,
        mappings: [
          {
            sourceField: 'Account.Name',
            targetField: 'donor.organizationName',
            sampleValue: 'East Bay Community Foundation',
          },
          {
            sourceField: 'Opportunity.Amount',
            targetField: 'donation.amount',
            sampleValue: '$12,500',
          },
          {
            sourceField: 'npsp__Honoree_Name__c',
            targetField: 'donation.custom.honoree',
            sampleValue: 'Elena Vance',
            isCustom: true,
          },
        ],
      },
      error: null,
    });

    getConnectorStatusMock
      .mockResolvedValueOnce({
        data: {
          connection: {
            provider: 'salesforce',
            status: 'syncing',
            latest_run: {
              id: 'run_98a1f3bc99',
              status: 'running',
              source_totals: { contacts: 400, donations: 920, campaigns: 100 },
              synced_totals: { contacts: 400, donations: 220, campaigns: 0 },
              cursor_after: { slice_index: 2, estimated_slices: 5, quarantined_count: 0 },
            },
          },
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          connection: {
            provider: 'salesforce',
            status: 'connected',
            latest_run: {
              id: 'run_98a1f3bc99',
              status: 'success',
              source_totals: { contacts: 400, donations: 920, campaigns: 100 },
              synced_totals: { contacts: 400, donations: 918, campaigns: 100 },
              cursor_after: {
                slice_index: 5,
                estimated_slices: 5,
                quarantined_count: 2,
                reconciled_amount: 48250,
              },
            },
          },
        },
        error: null,
      });

    render(
      <PhilVaultLoginCard
        action={{
          kind: 'platform_vault_login',
          providerKey: 'salesforce',
          providerName: 'Salesforce',
          domain: 'salesforce.com',
          syncSummary: 'Read-only OAuth consent · nothing imports until you approve',
          authKind: 'oauth',
          destinationTab: 'donors',
        }}
        nonprofitId="np-harbor-1"
      />,
    );

    // Stage 1: Connect
    expect(screen.getByRole('button', { name: /Authorize Salesforce/i })).toBeInTheDocument();
    expect(screen.getByText('To Donors & Grants')).toBeInTheDocument();

    // Emit phil-connect-confirmed -> Stage 2: Schema Map
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, { detail: { provider: 'salesforce' } }),
      );
    });

    await waitFor(() => {
      expect(discoverConnectorSchemaMock).toHaveBeenCalledWith({
        nonprofitId: 'np-harbor-1',
        provider: 'salesforce',
      });
    });

    expect(await screen.findByText(/SCHEMA MAPPED · 1,420 RECORDS FOUND/i)).toBeInTheDocument();
    expect(screen.getByText('Nothing imports until you approve')).toBeInTheDocument();
    expect(screen.getByText('Account.Name')).toBeInTheDocument();
    expect(screen.getByText(/Sample: East Bay Community Foundation/i)).toBeInTheDocument();
    expect(screen.getByText(/\+6 custom fields preserved on record/i)).toBeInTheDocument();

    // Inspect Edit fields toggle before approving
    fireEvent.click(screen.getByRole('button', { name: /Edit fields/i }));
    expect(screen.getByText(/Preserve custom fields/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Edit fields/i }));

    // Switch to fake timers before advancing into Stage 3 polling
    vi.useFakeTimers({ shouldAdvanceTime: true });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Approve & port 1,420 records/i }));
    });

    expect(syncConnectorMock).toHaveBeenCalledWith({
      nonprofitId: 'np-harbor-1',
      provider: 'salesforce',
      fullSync: true,
      chunked: true,
    });

    // Stage 3: Live Porting
    expect(
      await screen.findByText(/PORTING LIVE · SLICE 2 OF 5 \(20S CHECKPOINTS\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/620 of 1,420 records written to Donors & Grants/i),
    ).toBeInTheDocument();
    expect(screen.getByText('44%')).toBeInTheDocument();
    expect(screen.getByTestId('porting-entity-done-contacts')).toBeInTheDocument();
    expect(screen.queryByTestId('porting-entity-done-donations')).toBeNull();
    expect(screen.queryByText(/Safe to close/i)).toBeNull();

    // Minimize & keep working event dispatch
    const minimized: unknown[] = [];
    const onMin = (e: Event) => minimized.push((e as CustomEvent).detail);
    window.addEventListener(PHIL_MINIMIZE_TO_CAPSULE_EVENT, onMin);
    fireEvent.click(screen.getByRole('button', { name: /Minimize & keep working/i }));
    window.removeEventListener(PHIL_MINIMIZE_TO_CAPSULE_EVENT, onMin);
    expect(minimized).toEqual([
      { provider: 'salesforce', providerName: 'Salesforce', synced: 620, total: 1420 },
    ]);

    // Advance 2,500ms -> Stage 4: Reconciled Receipt
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(await screen.findByText(/RECONCILED · 100% SOURCE PARITY/i)).toBeInTheDocument();
    expect(screen.getByText('[sync_run:run_98a1]')).toBeInTheDocument();
    expect(screen.getByText('Source count')).toBeInTheDocument();
    expect(screen.getByText('1,420')).toBeInTheDocument();
    expect(screen.getByText('Control sum')).toBeInTheDocument();
    expect(screen.getByText('$48,250')).toBeInTheDocument();
    expect(screen.getByText('Quarantined')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();

    const navEvents: unknown[] = [];
    const onNav = (e: Event) => navEvents.push((e as CustomEvent).detail);
    window.addEventListener(PHIL_UI_ACTION_EVENT, onNav);
    fireEvent.click(screen.getByRole('button', { name: /Open Donors & Grants/i }));
    window.removeEventListener(PHIL_UI_ACTION_EVENT, onNav);
    expect(navEvents.length).toBe(1);
  });

  it('handles zero source_totals progress copy and excluded field overrides cleanly', async () => {
    discoverConnectorSchemaMock.mockResolvedValue({
      data: {
        totalSourceRecords: 85,
        customFieldsCount: 2,
        mappings: [
          { sourceField: 'Board.Name', targetField: 'grant.title', sampleValue: 'FY27 Pipeline' },
          {
            sourceField: 'Column.Notes',
            targetField: 'grant.notes',
            sampleValue: 'Internal draft',
            optional: true,
          },
        ],
      },
      error: null,
    });

    getConnectorStatusMock
      .mockResolvedValueOnce({
        data: {
          connection: {
            provider: 'monday',
            status: 'syncing',
            latest_run: {
              id: 'monday9911',
              status: 'running',
              source_totals: {},
              synced_totals: { grants: 18, items: 42 },
            },
          },
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          connection: {
            provider: 'monday',
            status: 'connected',
            latest_run: {
              id: 'monday9911',
              status: 'degraded',
              source_totals: {},
              synced_totals: { grants: 25, items: 60 },
              cursor_after: { quarantined_count: 1 },
            },
          },
        },
        error: null,
      });

    render(
      <PhilVaultLoginCard
        action={{
          kind: 'platform_vault_login',
          providerKey: 'monday',
          providerName: 'Monday.com',
          domain: 'monday.com',
          syncSummary: 'Opens a secure form',
          authKind: 'vault_credentials',
          destinationTab: 'grants',
        }}
        nonprofitId="np-harbor-1"
      />,
    );

    await act(async () => {
      window.dispatchEvent(
        new CustomEvent(PHIL_CONNECT_CONFIRMED_EVENT, { detail: { provider: 'monday' } }),
      );
    });

    expect(await screen.findByText(/SCHEMA MAPPED · 85 RECORDS FOUND/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Edit fields/i }));
    fireEvent.click(screen.getByLabelText('Include Column.Notes'));

    vi.useFakeTimers({ shouldAdvanceTime: true });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Approve & port 85 records/i }));
    });

    expect(syncConnectorMock).toHaveBeenCalledWith({
      nonprofitId: 'np-harbor-1',
      provider: 'monday',
      fullSync: true,
      chunked: true,
      excludedFields: ['Column.Notes'],
    });

    expect(await screen.findByText('PORTING LIVE IN BACKGROUND')).toBeInTheDocument();
    expect(screen.getByText('60 records written so far')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(await screen.findByText(/RECONCILED · 100% SOURCE PARITY/i)).toBeInTheDocument();
    expect(screen.getByText('Synced rows')).toBeInTheDocument();
    expect(screen.getAllByText('85')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /Open Grants & Programs/i })).toBeInTheDocument();
  });
});
