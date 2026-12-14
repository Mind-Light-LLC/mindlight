import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { ExpandedContent } from './ExpandedContent';
import IntegrationsTab from '../../index';

const ui = vi.hoisted(() => ({
  isAdmin: true,
  errors: {} as Partial<Record<string, string>>,
  syncing: new Set<string>(),
  onSync: vi.fn(),
}));
vi.mock('@contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: ui.isAdmin }) }));
vi.mock('../../hooks/useIntegrationsLogic', () => ({
  useIntegrationsLogic: () => ({
    statuses: {
      salesforce: true,
      quickbooks: true,
      _lastSyncedAt: { salesforce: '2026-09-12T10:00:00Z', quickbooks: '2026-09-12T10:00:00Z' },
    },
    syncErrors: ui.errors,
    syncing: ui.syncing,
    handleSync: ui.onSync,
    expandedKey: 'salesforce',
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
    activeCat: null,
    setActiveCat: vi.fn(),
    connectingStripe: false,
    handleConnect: vi.fn(),
    handleReconnect: vi.fn(),
  }),
}));
vi.mock('@config/integrations/catalog', async (importOriginal) => {
  const catalog = await importOriginal<typeof import('@config/integrations/catalog')>();
  return {
    ...catalog,
    CONNECTORS: catalog.CONNECTORS.filter((spec) =>
      ['salesforce', 'quickbooks'].includes(spec.key),
    ),
  };
});
vi.mock('../../../../integrations/PlaidLink', () => ({ default: () => null }));
vi.mock('@components/ui/Modal', () => ({ Modal: () => null }));
vi.mock('../../../../integrations/LGLConnect', () => ({ default: () => null }));
vi.mock('../../../../integrations/ApiKeyConnect', () => ({ default: () => null }));
vi.mock('../../../../integrations/KeelaCsvImport', () => ({ KeelaCsvImport: () => null }));
vi.mock('../PlaidWorkflowsModal', () => ({ PlaidWorkflowsModal: () => null }));
vi.mock('../BringAnything', () => ({ BringAnything: () => null, openBringAnything: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  ui.isAdmin = true;
  ui.errors = {};
  ui.syncing = new Set();
});
afterEach(cleanup);

/**
 * Launch blocker B3 — the fabricated "AI Data Intake Engine" pipeline
 * (IntakeIngestorPipeline) was removed. It rendered a scripted fake-Phil,
 * hard-coded confidence scores, and a "Commit & Sync Data" button that wrote
 * nothing while claiming success. Its only in-tab entry point was the
 * "Data Pipeline" button in the connected-integration action bar.
 *
 * These tests guard that:
 *  1. No real org can reach the fake pipeline from a connected integration.
 *  2. The genuine connected action bar (Sync Now) still renders — the removal
 *     was surgical, not a regression of the whole card.
 */

const baseProps = {
  item: {
    key: 'salesforce',
    name: 'Salesforce',
    fullDesc: 'Sync Salesforce donor and opportunity data.',
    features: ['CRM', 'Donors'],
    color: '#00A1E0',
  },
  connected: true,
  isAdmin: true,
  isSyncing: false,
  isConnecting: false,
  connectorMeta: null,
  lastSyncedAt: '2026-01-01T00:00:00.000Z',
  onConnect: vi.fn(),
  onSync: vi.fn(),
  onReconnect: vi.fn(),
  onOpenWorkflows: vi.fn(),
  syncable: ['salesforce', 'quickbooks', 'plaid', 'littlegreenlight'],
  hasReconnect: ['littlegreenlight'],
};

describe('B3: fake AI Data Intake Engine pipeline is gone', () => {
  it('shows no "Data Pipeline" affordance on a connected integration', () => {
    render(<ExpandedContent {...baseProps} />);
    expect(screen.queryByText('Data Pipeline')).toBeNull();
  });

  it('still renders the real connected action bar (Sync Now)', () => {
    render(<ExpandedContent {...baseProps} />);
    expect(screen.getByText('Sync Now')).toBeInTheDocument();
  });

  it('no longer accepts pipeline plumbing props (onViewPipeline / hasPipeline)', () => {
    // Passing the old props must be a no-op, not resurrect a hidden button.
    const oldProps = {
      onViewPipeline: vi.fn(),
      hasPipeline: ['salesforce', 'quickbooks', 'stripe'],
    };
    render(<ExpandedContent {...baseProps} {...oldProps} />);
    expect(screen.queryByText('Data Pipeline')).toBeNull();
  });

  it('the IntakeIngestorPipeline module was deleted', () => {
    expect(
      existsSync(
        resolve(process.cwd(), 'src/features/financials/components/IntakeIngestorPipeline.tsx'),
      ),
    ).toBe(false);
    expect(
      existsSync(
        resolve(process.cwd(), 'src/features/financials/components/intake-ingestor-pipeline'),
      ),
    ).toBe(false);
  });
});

describe('sync failure feedback', () => {
  it('renders an accessible failure beside an enabled retry and hides the live badge', () => {
    render(<ExpandedContent {...baseProps} syncError="Request timed out." />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Salesforce sync failed. Request timed out.',
    );
    const retry = screen.getByRole('button', { name: 'Retry sync' });
    expect(retry).toBeEnabled();
    fireEvent.click(retry);
    expect(baseProps.onSync).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'click' }),
      'salesforce',
    );
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument();
  });

  it('shows a failure without giving non-admins a sync action', () => {
    render(<ExpandedContent {...baseProps} isAdmin={false} syncError="Request timed out." />);
    expect(screen.getByRole('alert')).toHaveTextContent('An administrator can retry.');
    expect(screen.queryByRole('button', { name: /Retry sync|Sync Now/ })).not.toBeInTheDocument();
  });

  it('disables the sync action while the provider is pending', () => {
    render(<ExpandedContent {...baseProps} isSyncing />);
    const pending = screen.getByRole('button', { name: 'Syncing...' });
    expect(pending).toBeDisabled();
    fireEvent.click(pending);
    expect(baseProps.onSync).not.toHaveBeenCalled();
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument();
  });

  it('clears failure feedback for pending retry and returns to connected state', () => {
    const { rerender } = render(<ExpandedContent {...baseProps} syncError="Request timed out." />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(<ExpandedContent {...baseProps} isSyncing />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Syncing...' })).toBeDisabled();
    rerender(<ExpandedContent {...baseProps} />);
    expect(screen.getByRole('button', { name: 'Sync Now' })).toBeEnabled();
    expect(screen.getByText('CONNECTED')).toBeInTheDocument();
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument();
  });

  it('retains the connect action when the provider is not connected', () => {
    render(<ExpandedContent {...baseProps} connected={false} syncError="Previous sync failed." />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry sync' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect Integration' })).toBeEnabled();
  });
});

describe('IntegrationsTab sync state wiring', () => {
  it('passes a failed provider to its card while idle providers remain connected', () => {
    ui.errors = { salesforce: 'Request timed out.' };
    render(<IntegrationsTab nonprofitId="np-1" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Request timed out.');
    const salesforce = screen.getByRole('button', { name: /Salesforce/ });
    expect(within(salesforce).queryByText('Syncing')).not.toBeInTheDocument();
    expect(within(salesforce).getByText('Connected')).toBeInTheDocument();
    const quickbooks = screen.getByRole('button', { name: /QuickBooks/ });
    expect(within(quickbooks).getByText('Connected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry sync' }));
    expect(ui.onSync).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'click' }),
      'salesforce',
    );
  });

  it('shows pending activity on the tile and disables its action', () => {
    ui.syncing = new Set(['salesforce']);
    render(<IntegrationsTab nonprofitId="np-1" />);
    expect(screen.getByRole('button', { name: 'Syncing...' })).toBeDisabled();
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('button', { name: /Salesforce/ })).queryByText('Syncing'),
    ).toBeInTheDocument();
  });

  it('preserves the admin restriction from the auth context during a failed sync', () => {
    ui.isAdmin = false;
    ui.errors = { salesforce: 'Request timed out.' };
    render(<IntegrationsTab nonprofitId="np-1" />);
    expect(screen.getByRole('alert')).toHaveTextContent('An administrator can retry.');
    expect(screen.queryByRole('button', { name: /Retry sync|Sync Now/ })).not.toBeInTheDocument();
  });
});

describe('connector promises', () => {
  it.each([
    { connected: true, syncError: undefined },
    { connected: true, syncError: 'Request timed out.' },
    { connected: false, syncError: undefined },
  ])('does not promise provider guarantees for %j', (state) => {
    render(<ExpandedContent {...baseProps} {...state} />);
    expect(screen.queryAllByText(/AES-256|Real-time|Auto-refresh/)).toHaveLength(0);
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument();
  });
});
