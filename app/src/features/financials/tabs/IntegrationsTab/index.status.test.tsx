import React from 'react';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { useIntegrationsLogic } from './hooks/useIntegrationsLogic';
import IntegrationsTab from './index';

type Logic = ReturnType<typeof useIntegrationsLogic>;
const ui = vi.hoisted(() => ({
  statuses: {} as Logic['statuses'],
  syncing: new Set<string>(),
  syncErrors: {} as Partial<Record<string, string>>,
  expandedKey: 'salesforce',
}));

vi.mock('@contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: true }) }));
vi.mock('./hooks/useIntegrationsLogic', () => ({
  useIntegrationsLogic: () =>
    ({
      statuses: ui.statuses,
      syncing: ui.syncing,
      syncErrors: ui.syncErrors,
      expandedKey: ui.expandedKey,
      setExpandedKey: vi.fn(),
      fetchStatuses: vi.fn(),
      showPlaid: false,
      setShowPlaid: vi.fn(),
      showWorkflows: false,
      setShowWorkflows: vi.fn(),
      showLgl: false,
      setShowLgl: vi.fn(),
      apiKeyProvider: null,
      setApiKeyProvider: vi.fn(),
      filter: '',
      setFilter: vi.fn(),
      hoveredKey: null,
      setHoveredKey: vi.fn(),
      activeCat: null,
      setActiveCat: vi.fn(),
      connectingStripe: false,
      handleConnect: vi.fn(),
      handleSync: vi.fn(),
      handleReconnect: vi.fn(),
    }) satisfies Logic,
}));
vi.mock('@config/integrations/catalog', async (importOriginal) => {
  const catalog = await importOriginal<typeof import('@config/integrations/catalog')>();
  return {
    ...catalog,
    CONNECTORS: catalog.CONNECTORS.filter((spec) =>
      ['salesforce', 'quickbooks', 'stripe'].includes(spec.key),
    ),
  };
});
vi.mock('../../integrations/PlaidLink', () => ({ default: () => null }));
vi.mock('@components/ui/Modal', () => ({ Modal: () => null }));
vi.mock('../../integrations/LGLConnect', () => ({ default: () => null }));
vi.mock('../../integrations/ApiKeyConnect', () => ({ default: () => null }));
vi.mock('../../integrations/KeelaCsvImport', () => ({ KeelaCsvImport: () => null }));
vi.mock('./components/PlaidWorkflowsModal', () => ({ PlaidWorkflowsModal: () => null }));
vi.mock('./components/BringAnything', () => ({
  BringAnything: () => null,
  openBringAnything: vi.fn(),
}));

beforeAll(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterAll(() => vi.restoreAllMocks());

beforeEach(() => {
  ui.statuses = { salesforce: true, quickbooks: true, stripe: true };
  ui.syncing = new Set();
  ui.syncErrors = {};
  ui.expandedKey = 'salesforce';
});
afterEach(cleanup);

function tile(name: string) {
  return within(screen.getByRole('button', { name: new RegExp(name) }));
}

describe('connector activity claims', () => {
  it.each([
    {
      label: 'historical timestamp',
      provider: 'salesforce',
      name: 'Salesforce',
      at: '2020-01-02T03:04:05Z',
      meta: {},
    },
    {
      label: 'absent timestamp',
      provider: 'salesforce',
      name: 'Salesforce',
      at: undefined,
      meta: {},
    },
    {
      label: 'malformed timestamp',
      provider: 'salesforce',
      name: 'Salesforce',
      at: 'not-a-date',
      meta: {},
    },
    { label: 'Stripe sentinel', provider: 'stripe', name: 'Stripe', at: 'always', meta: {} },
    {
      label: 'failed run start',
      provider: 'salesforce',
      name: 'Salesforce',
      at: '2026-09-12T10:00:00Z',
      meta: {
        status: 'failed',
        latest_run: { status: 'failed', started_at: '2026-09-12T10:00:00Z' },
      },
    },
  ])('keeps $label separate from a request in progress', async ({ provider, name, at, meta }) => {
    ui.statuses._lastSyncedAt = { [provider]: at };
    ui.statuses._connectorMeta = { [provider]: meta };
    ui.expandedKey = provider;
    render(<IntegrationsTab nonprofitId="np-1" />);
    expect(tile(name).getByText('Connected')).toBeVisible();
    expect(tile(name).queryByText('Syncing')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Syncing')).not.toBeInTheDocument();
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Recorded sync activity')).toBeVisible());
    expect(screen.queryByText(/Invalid Date|Last Sync|Not yet synced/)).not.toBeInTheDocument();
  });

  it('shows only the pending provider as Syncing and returns to Connected after settlement', () => {
    ui.statuses._lastSyncedAt = { salesforce: '2020-01-02T03:04:05Z', quickbooks: 'always' };
    ui.syncing = new Set(['salesforce']);
    const { rerender } = render(<IntegrationsTab nonprofitId="np-1" />);
    expect(tile('Salesforce').getByText('Syncing')).toBeVisible();
    expect(tile('QuickBooks').getByText('Connected')).toBeVisible();
    expect(screen.getAllByLabelText('Syncing')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Syncing...' })).toBeDisabled();
    ui.syncing = new Set();
    rerender(<IntegrationsTab nonprofitId="np-1" />);
    expect(tile('Salesforce').getByText('Connected')).toBeVisible();
    expect(screen.queryByLabelText('Syncing')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync Now' })).toBeEnabled();
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument();
  });

  it('keeps a running request visible if the saved connection status changes', () => {
    ui.statuses = { salesforce: false };
    ui.syncing = new Set(['salesforce']);
    render(<IntegrationsTab nonprofitId="np-1" />);
    expect(tile('Salesforce').getByText('Syncing')).toBeVisible();
    expect(screen.getAllByLabelText('Syncing')).toHaveLength(1);
  });

  it('shows a failed request beside Connected without a live activity claim', () => {
    ui.syncErrors = { salesforce: 'Request timed out.' };
    ui.statuses._lastSyncedAt = { salesforce: '2026-09-12T10:00:00Z' };
    render(<IntegrationsTab nonprofitId="np-1" />);
    expect(tile('Salesforce').getByText('Connected')).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('Request timed out.');
    expect(screen.getByRole('button', { name: 'Retry sync' })).toBeEnabled();
    expect(screen.queryByLabelText('Syncing')).not.toBeInTheDocument();
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument();
  });

  it('offers connection without blanket guarantees for a disconnected provider', () => {
    ui.statuses = {};
    render(<IntegrationsTab nonprofitId="np-1" />);
    expect(screen.getByRole('button', { name: 'Connect Integration' })).toBeEnabled();
    expect(tile('Salesforce').getByText('Connect')).toBeVisible();
    expect(screen.queryAllByText(/AES-256|Real-time|Auto-refresh|LIVE/)).toHaveLength(0);
    expect(screen.queryByTestId('settings-open-connector-vault-btn')).toBeNull();
  });
});
