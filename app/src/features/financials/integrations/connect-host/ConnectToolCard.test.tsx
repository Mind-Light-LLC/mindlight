import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { ConnectorReadinessEntry } from '@api/domains/integrations';
import { CONNECTORS } from '@config/integrations/catalog';
import { ConnectToolCard } from './ConnectToolCard';

const mkReady = (provider: string, p: Partial<ConnectorReadinessEntry> = {}) =>
  ({ provider, syncedCounts: {}, ...p }) as ConnectorReadinessEntry;

describe('ConnectToolCard', () => {
  const qb = CONNECTORS.find((c) => c.key === 'quickbooks')!;
  const plaid = CONNECTORS.find((c) => c.key === 'plaid')!;
  const submittable = CONNECTORS.find((c) => c.key === 'submittable')!;
  const netsuite = CONNECTORS.find((c) => c.key === 'netsuite')!;
  const candid = CONNECTORS.find((c) => c.key === 'candid')!;

  it('renders idle and connected states with metrics and destination pill', () => {
    const onConnect = vi.fn();
    const onSyncNow = vi.fn();
    const { rerender } = render(<ConnectToolCard spec={qb} phase="idle" onConnect={onConnect} />);
    expect(screen.getByTestId('connect-tool-destination-quickbooks')).toHaveTextContent(
      'To Finance',
    );
    const qbBadge = screen.getByTestId('connect-tool-badge-quickbooks');
    expect(qbBadge).toHaveAttribute('data-contrast-audit', 'skip');
    expect(qbBadge.querySelector('img')?.getAttribute('src')).toBe(
      '/logos/integrations/quickbooks.svg',
    );
    expect(screen.queryByTestId('connect-tool-live-btn-quickbooks')).toBeNull();
    fireEvent.click(screen.getByTestId('connect-tool-btn-quickbooks'));
    expect(onConnect).toHaveBeenCalledWith('quickbooks');

    rerender(<ConnectToolCard spec={submittable} onConnect={onConnect} />);
    expect(
      screen
        .getByTestId('connect-tool-badge-submittable')
        .querySelector('img')
        ?.getAttribute('src'),
    ).toBe('/logos/integrations/submittable.svg');

    rerender(<ConnectToolCard spec={netsuite} onConnect={onConnect} />);
    expect(screen.getByTestId('connect-tool-badge-netsuite').querySelector('img')).toBeNull();

    const r = mkReady('quickbooks', { connected: true, syncedCounts: { transactions: 128 } });
    rerender(
      <ConnectToolCard spec={qb} readiness={r} onConnect={onConnect} onSyncNow={onSyncNow} />,
    );
    const dest = screen.getByTestId('connect-tool-destination-quickbooks');
    expect(dest).toHaveTextContent('Added to Finance');
    const details = screen.getByTestId('connect-tool-synced-details-quickbooks');
    expect(details).toHaveTextContent('128');
    expect(details).not.toHaveTextContent('5,412');
    fireEvent.click(screen.getByTestId('connect-tool-sync-btn-quickbooks'));
    expect(onSyncNow).toHaveBeenCalledWith('quickbooks');
  });

  it('renders guided intake Connect with Phil, Portal sign-in, syncing, and Reconnect states', () => {
    const onConnect = vi.fn();
    const onPortal = vi.fn();
    const { rerender } = render(
      <ConnectToolCard spec={candid} onConnect={onConnect} onPortalSignIn={onPortal} />,
    );
    fireEvent.click(screen.getByTestId('connect-tool-btn-candid'));
    expect(onConnect).toHaveBeenCalledWith('candid');
    const portal = screen.getByTestId('connect-tool-portal-btn-candid');
    expect(portal).toHaveTextContent('Vendor site');
    expect(portal).toHaveAttribute(
      'aria-label',
      'Open Candid in a new tab. This does not connect Phil.',
    );
    expect(screen.getByTestId('connect-tool-card-candid')).toHaveTextContent(
      'Opening the vendor site does not connect Phil.',
    );
    expect(screen.getByTestId('connect-tool-card-candid')).toHaveAttribute(
      'data-connected',
      'false',
    );
    fireEvent.click(portal);
    expect(onPortal).toHaveBeenCalledWith(candid, 'candid.org');

    rerender(<ConnectToolCard spec={plaid} phase="syncing" onConnect={onConnect} />);
    expect(screen.getByTestId('connect-tool-status-plaid')).toHaveTextContent('Syncing');

    const err = mkReady('quickbooks', { status: 'error', reauthRequired: true });
    rerender(
      <ConnectToolCard spec={qb} phase="reauth_required" readiness={err} onConnect={onConnect} />,
    );
    expect(screen.getByTestId('connect-tool-btn-quickbooks')).toHaveTextContent('Reconnect');
  });

  it('renders operational badges and Vault & check trigger for connected or failed cards', () => {
    const onConnect = vi.fn();
    const onOpenVault = vi.fn();
    const node = (r: ConnectorReadinessEntry, phase?: 'reauth_required') => (
      <ConnectToolCard
        spec={qb}
        phase={phase}
        readiness={r}
        onConnect={onConnect}
        onOpenVault={onOpenVault}
      />
    );
    const { rerender } = render(
      node(mkReady('quickbooks', { connected: true, verificationState: 'verified' })),
    );
    const badge = () => screen.getByTestId('connect-tool-operational-quickbooks');
    expect(badge()).toHaveTextContent('✓ Operational');
    fireEvent.click(screen.getByTestId('connect-tool-vault-quickbooks'));
    expect(onOpenVault).toHaveBeenCalledWith('quickbooks');
    rerender(node(mkReady('quickbooks', { connected: true, verificationState: 'untested' })));
    expect(badge()).toHaveTextContent('○ Unchecked');
    rerender(
      node(
        mkReady('quickbooks', { status: 'error', verificationState: 'failed' }),
        'reauth_required',
      ),
    );
    expect(badge()).toHaveTextContent('! Not operational');
    expect(screen.getByTestId('connect-tool-vault-quickbooks')).toBeInTheDocument();
  });

  it('renders live porting details with progress width, non-amount source totals, slice index, and quarantined note', () => {
    const monday = CONNECTORS.find((c) => c.key === 'monday')!;
    const onConnect = vi.fn();
    const portingReadiness = mkReady('monday', {
      connected: true,
      status: 'syncing',
      syncRunStatus: 'running',
      syncedCounts: { boards: 4, items: 116 },
      sourceTotals: { boards: 4, items: 476, donations_amount: 55000 },
      sliceIndex: 2,
      estimatedSlices: 5,
    });

    const { rerender } = render(
      <ConnectToolCard spec={monday} readiness={portingReadiness} onConnect={onConnect} />,
    );

    expect(screen.getByTestId('connect-tool-status-monday')).toHaveTextContent('Porting');
    expect(screen.getByTestId('connect-tool-status-monday')).toHaveTextContent('Syncing');
    const panel = screen.getByTestId('connect-tool-porting-details-monday');
    expect(panel).toHaveTextContent('120 / 480 records');
    expect(panel).toHaveTextContent('20s slice #2');
    expect(panel).toHaveTextContent(
      'Runs in 20s background slices. Closing this drawer never interrupts the import.',
    );
    const bar = screen.getByRole('progressbar', { name: /Monday\.com live porting progress/i });
    expect(bar).toHaveStyle({ width: '25%' });

    const doneReadiness = mkReady('monday', {
      connected: true,
      status: 'connected',
      syncRunStatus: 'completed',
      syncedCounts: { boards: 4, items: 476 },
      quarantinedCount: 3,
    });
    rerender(<ConnectToolCard spec={monday} readiness={doneReadiness} onConnect={onConnect} />);
    expect(screen.queryByTestId('connect-tool-porting-details-monday')).toBeNull();
    expect(screen.getByTestId('connect-tool-quarantined-monday')).toHaveTextContent(
      '3 flagged for review · 0 silently dropped',
    );
  });
});
