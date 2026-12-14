import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { API_KEY_PROVIDER_KEYS } from '../apiKeyProviders';
import {
  PHIL_CONNECT_CONFIRMED_EVENT,
  formatConnectConfirmation,
  parseOAuthConnectReturn,
  resolveConnectDestination,
  useConnectLauncher,
  type PhilConnectConfirmation,
} from './useConnectLauncher';

/**
 * These assert the property that was missing: a connector whose `connect()`
 * returns a consent URL must send the browser there, and one that cannot start
 * must NOT report success.
 *
 * The defect: `hubspot` and `blackbaud` sat in a list called UNIFIED_PROVIDERS
 * whose branch read only `error`, discarded `data`, and fired `onConnected()`.
 * The user was told the connection worked, no consent screen ever appeared, and
 * no token was obtained. Nothing downstream treats an empty connector as wrong,
 * so the lie was durable.
 */

const connectProvider = vi.fn();
const salesforceAuth = vi.fn();
const quickbooksAuth = vi.fn();
const getConnectorStatus = vi.fn();
const syncConnector = vi.fn();
const setConnectorCustody = vi.fn();
const createStripeConnectAccount = vi.fn();
const alertDialog = vi.fn();

vi.mock('@api', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    integrationsApi: {
      ...(actual.integrationsApi as object),
      connectProvider: (...a: unknown[]) => connectProvider(...a),
      salesforceAuth: (...a: unknown[]) => salesforceAuth(...a),
      quickbooksAuth: (...a: unknown[]) => quickbooksAuth(...a),
      getConnectorStatus: (...a: unknown[]) => getConnectorStatus(...a),
      syncConnector: (...a: unknown[]) => syncConnector(...a),
      setConnectorCustody: (...a: unknown[]) => setConnectorCustody(...a),
    },
    financialsApi: {
      ...(actual.financialsApi as object),
      createStripeConnectAccount: (...a: unknown[]) => createStripeConnectAccount(...a),
    },
  };
});

vi.mock('@components/ui/AlertDialog', () => ({ useAlertDialog: () => alertDialog }));

/** jsdom refuses assignment to window.location, so swap in a plain object. */
function captureNavigation(): { get href(): string } {
  const loc = { href: '' };
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: loc as unknown as Location,
  });
  return loc;
}

describe('useConnectLauncher', () => {
  beforeEach(() => {
    connectProvider.mockReset();
    salesforceAuth.mockReset();
    quickbooksAuth.mockReset();
    getConnectorStatus.mockReset();
    createStripeConnectAccount.mockReset();
    syncConnector.mockReset().mockResolvedValue({ data: { queued: true }, error: null });
    setConnectorCustody.mockReset().mockResolvedValue({ data: { ok: true }, error: null });
    alertDialog.mockReset();
  });

  it.each(['blackbaud', 'financialedge', 'hubspot'])(
    '%s sends the browser to the consent screen',
    async (provider) => {
      const loc = captureNavigation();
      connectProvider.mockResolvedValue({
        data: { url: `https://oauth2.sky.blackbaud.com/authorization?p=${provider}` },
        error: null,
      });

      const { result } = renderHook(() => useConnectLauncher('org-1'));
      await act(async () => {
        await result.current.connect(provider);
      });

      expect(connectProvider).toHaveBeenCalledWith(
        expect.objectContaining({ provider, nonprofitId: 'org-1' }),
      );
      expect(loc.href).toContain('oauth2.sky.blackbaud.com');
      expect(alertDialog).not.toHaveBeenCalled();
    },
  );

  it('a response with NO url is an error, never a silent success', async () => {
    const loc = captureNavigation();
    connectProvider.mockResolvedValue({ data: {}, error: null });

    const { result } = renderHook(() => useConnectLauncher('org-1'));
    await act(async () => {
      await result.current.connect('blackbaud');
    });

    expect(loc.href).toBe('');
    expect(alertDialog).toHaveBeenCalledWith(expect.objectContaining({ variant: 'error' }));
    // The message has to say nothing was connected, because the user is about to
    // decide whether retrying is safe.
    expect(alertDialog.mock.calls[0][0].message).toContain('Nothing was connected');
  });

  it('a rejected connect does not navigate and does not claim success', async () => {
    const loc = captureNavigation();
    connectProvider.mockResolvedValue({ data: null, error: new Error('boom') });

    const { result } = renderHook(() => useConnectLauncher('org-1'));
    await act(async () => {
      await result.current.connect('financialedge');
    });

    expect(loc.href).toBe('');
    expect(alertDialog).toHaveBeenCalledWith(expect.objectContaining({ variant: 'error' }));
  });

  /**
   * Salesforce has its own endpoint but must keep the shared failure contract.
   * The defect these three pin down: its branch destructured only `data` from
   * an api client that never throws, so every failure and every url-less
   * response returned with no dialog. A nonprofit clicking Connect saw
   * nothing happen at all.
   */
  it('salesforce sends the browser to the consent screen', async () => {
    const loc = captureNavigation();
    salesforceAuth.mockResolvedValue({
      data: { url: 'https://login.salesforce.com/services/oauth2/authorize?client_id=x' },
      error: null,
    });

    const { result } = renderHook(() => useConnectLauncher('org-1'));
    await act(async () => {
      await result.current.connect('salesforce');
    });

    expect(salesforceAuth).toHaveBeenCalledWith(expect.objectContaining({ nonprofitId: 'org-1' }));
    expect(loc.href).toContain('login.salesforce.com');
    expect(alertDialog).not.toHaveBeenCalled();
  });

  it('a salesforce error is told to the user, never only to the console', async () => {
    const loc = captureNavigation();
    salesforceAuth.mockResolvedValue({ data: null, error: new Error('boom') });

    const { result } = renderHook(() => useConnectLauncher('org-1'));
    await act(async () => {
      await result.current.connect('salesforce');
    });

    expect(loc.href).toBe('');
    expect(alertDialog).toHaveBeenCalledWith(expect.objectContaining({ variant: 'error' }));
    expect(alertDialog.mock.calls[0][0].message).toContain('Nothing was connected');
  });

  it('a salesforce response with NO url is an error, never a silent success', async () => {
    const loc = captureNavigation();
    salesforceAuth.mockResolvedValue({ data: {}, error: null });

    const { result } = renderHook(() => useConnectLauncher('org-1'));
    await act(async () => {
      await result.current.connect('salesforce');
    });

    expect(loc.href).toBe('');
    expect(alertDialog).toHaveBeenCalledWith(expect.objectContaining({ variant: 'error' }));
  });

  /**
   * QuickBooks had the identical defect one branch up: only `data` was read,
   * so its catch, dialog and all, was dead code and every failure was silent.
   */
  it('quickbooks sends the browser to the consent screen', async () => {
    const loc = captureNavigation();
    quickbooksAuth.mockResolvedValue({
      data: { url: 'https://appcenter.intuit.com/connect/oauth2?client_id=x' },
      error: null,
    });

    const { result } = renderHook(() => useConnectLauncher('org-1'));
    await act(async () => {
      await result.current.connect('quickbooks');
    });

    expect(quickbooksAuth).toHaveBeenCalledWith(expect.objectContaining({ nonprofitId: 'org-1' }));
    expect(loc.href).toContain('appcenter.intuit.com');
    expect(alertDialog).not.toHaveBeenCalled();
  });

  it.each([
    ['a returned error', { data: null, error: new Error('boom') }],
    ['a response with NO url', { data: {}, error: null }],
  ])('quickbooks surfaces %s, never a silent no-op', async (_case, response) => {
    const loc = captureNavigation();
    quickbooksAuth.mockResolvedValue(response);

    const { result } = renderHook(() => useConnectLauncher('org-1'));
    await act(async () => {
      await result.current.connect('quickbooks');
    });

    expect(loc.href).toBe('');
    expect(alertDialog).toHaveBeenCalledWith(expect.objectContaining({ variant: 'error' }));
    expect(alertDialog.mock.calls[0][0].message).toContain('Nothing was connected');
  });

  it('a stripe response with NO url is an error, and the spinner still resets', async () => {
    const loc = captureNavigation();
    createStripeConnectAccount.mockResolvedValue({ data: {}, error: null });

    const { result } = renderHook(() => useConnectLauncher('org-1'));
    await act(async () => {
      await result.current.connect('stripe');
    });

    expect(loc.href).toBe('');
    expect(alertDialog).toHaveBeenCalledWith(expect.objectContaining({ variant: 'error' }));
    expect(result.current.connectingStripe).toBe(false);
  });

  it.each([...API_KEY_PROVIDER_KEYS])(
    '%s opens the key form rather than calling a server that will throw',
    async (provider) => {
      const { result } = renderHook(() => useConnectLauncher('org-1'));
      await act(async () => {
        await result.current.connect(provider);
      });

      // Two defects, in sequence, both asserted here.
      //
      // First: the adapter throws without an apiKey (Neon also without orgId),
      // and the original code called it anyway, so every attempt surfaced as a
      // generic outage.
      //
      // Then the fix for that raised a warning telling the user to email us,
      // which left four finished adapters permanently unreachable. `connect`
      // must now open the form that collects the credential; calling the server
      // from here is still wrong, because the payload is not assembled yet.
      expect(connectProvider).not.toHaveBeenCalled();
      expect(alertDialog).not.toHaveBeenCalled();
      expect(result.current.apiKeyProvider).toBe(provider);
    },
  );

  it('closing the key form clears the open provider', async () => {
    const { result } = renderHook(() => useConnectLauncher('org-1'));
    await act(async () => {
      await result.current.connect('bloomerang');
    });
    expect(result.current.apiKeyProvider).toBe('bloomerang');

    act(() => result.current.setApiKeyProvider(null));
    expect(result.current.apiKeyProvider).toBeNull();
  });

  it('a sandbox tenant never reaches a live provider', async () => {
    const { result } = renderHook(() => useConnectLauncher('mind-light-test-nonprofit'));
    await act(async () => {
      await result.current.connect('blackbaud');
    });
    expect(connectProvider).not.toHaveBeenCalled();
    expect(alertDialog).toHaveBeenCalledWith(expect.objectContaining({ variant: 'warning' }));
  });

  it('formats grounded QuickBooks confirmation with synced record counts and Finance view link', () => {
    const confirmation = formatConnectConfirmation('quickbooks', {
      synced: { transactions: 84, accounts: 5 },
    });

    expect(confirmation.provider).toBe('quickbooks');
    expect(confirmation.providerName).toBe('QuickBooks');
    expect(confirmation.status).toBe('synced');
    expect(confirmation.totalSynced).toBe(89);
    expect(confirmation.destination).toEqual(resolveConnectDestination('quickbooks'));
    expect(confirmation.destination.href).toBe('/dashboard/financials');
    expect(confirmation.message).toBe(
      'QuickBooks connected. Synced 84 transactions and 5 accounts. [Open Finance view](/dashboard/financials)',
    );
  });

  it('formats grounded Bloomerang confirmation with synced counts and Donor Directory link', () => {
    const confirmation = formatConnectConfirmation('bloomerang', {
      synced: { constituents: 142, gifts: 318 },
    });

    expect(confirmation.provider).toBe('bloomerang');
    expect(confirmation.providerName).toBe('Bloomerang');
    expect(confirmation.status).toBe('synced');
    expect(confirmation.totalSynced).toBe(460);
    expect(confirmation.destination.href).toBe('/dashboard/donors/directory');
    expect(confirmation.message).toBe(
      'Bloomerang connected. Synced 142 constituents and 318 gifts. [Open Donor Directory](/dashboard/donors/directory)',
    );
  });

  it('reports honest zero status when initial sync completes with 0 records', () => {
    const confirmation = formatConnectConfirmation('bloomerang', {
      synced: { constituents: 0, gifts: 0 },
      status: 'completed',
    });

    expect(confirmation.status).toBe('empty');
    expect(confirmation.totalSynced).toBe(0);
    expect(confirmation.message).toBe(
      'Bloomerang connected. Initial sync completed with 0 synced records. [Open Donor Directory](/dashboard/donors/directory)',
    );
  });

  it('reports honest queued status when initial sync is pending or queued', () => {
    const confirmation = formatConnectConfirmation('quickbooks', {
      queued: true,
      jobId: 'job_qb_1',
    });

    expect(confirmation.status).toBe('queued');
    expect(confirmation.totalSynced).toBe(0);
    expect(confirmation.message).toBe(
      'QuickBooks connected. Initial sync is queued (0 records synced yet, pending completion). [Open Finance view](/dashboard/financials)',
    );
  });

  it('confirmConnection reads live connector status when summary is omitted and emits callback and event', async () => {
    getConnectorStatus.mockResolvedValue({
      data: {
        connections: [
          {
            provider: 'bloomerang',
            status: 'connected',
            latest_run: {
              status: 'completed',
              synced_totals: { constituents: 24, donations: 61 },
            },
          },
        ],
      },
      error: null,
    });

    const onConnected = vi.fn();
    const events: PhilConnectConfirmation[] = [];
    const onEvent = (e: Event) => {
      events.push((e as CustomEvent<PhilConnectConfirmation>).detail);
    };
    window.addEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onEvent);

    const { result } = renderHook(() => useConnectLauncher('org-1', { onConnected }));
    let returned: PhilConnectConfirmation | undefined;
    await act(async () => {
      returned = await result.current.confirmConnection('bloomerang');
    });

    window.removeEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onEvent);

    expect(getConnectorStatus).toHaveBeenCalledWith('org-1', 'bloomerang');
    expect(returned?.status).toBe('synced');
    expect(returned?.message).toBe(
      'Bloomerang connected. Synced 24 constituents and 61 donations. [Open Donor Directory](/dashboard/donors/directory)',
    );
    expect(onConnected).toHaveBeenCalledWith(returned);
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual(returned);
    expect(result.current.lastConfirmation).toEqual(returned);
  });

  it('parses OAuth return query parameters for QuickBooks and generic connected providers', () => {
    expect(parseOAuthConnectReturn('?qb_connected=true&transactions=52&accounts=3')).toEqual({
      provider: 'quickbooks',
      summary: { synced: { transactions: 52, accounts: 3 } },
    });
    expect(parseOAuthConnectReturn('?connected=bloomerang&sync_status=queued')).toEqual({
      provider: 'bloomerang',
      summary: { status: 'queued' },
    });
    expect(parseOAuthConnectReturn('')).toBeNull();
  });

  it('extracts live porting sourceTotals (excluding *_amount), sliceIndex, quarantinedCount, and syncRunId while keeping queued status during running slices', () => {
    const midPort = formatConnectConfirmation('monday', {
      connection: {
        provider: 'monday',
        status: 'syncing',
        latest_run: {
          id: 'run_m_42',
          status: 'running',
          source_totals: { boards: 4, items: 476, donations_amount: 18200 },
          synced_totals: { boards: 4, items: 116 },
          errors: [{ row: 9 }],
          cursor_after: { slice_index: 2, estimated_slices: 5 },
        },
      },
    });

    expect(midPort.providerName).toBe('Monday.com');
    expect(midPort.status).toBe('queued');
    expect(midPort.totalSynced).toBe(120);
    expect(midPort.totalSource).toBe(480);
    expect(midPort.sliceIndex).toBe(2);
    expect(midPort.estimatedSlices).toBe(5);
    expect(midPort.quarantinedCount).toBe(1);
    expect(midPort.syncRunId).toBe('run_m_42');
  });

  it('startChunkedSync passes fullSync: true, chunked: true, and resolved custody for every provider', async () => {
    const { result } = renderHook(() => useConnectLauncher('org-1'));
    await act(async () => {
      await result.current.startChunkedSync('quickbooks');
    });
    expect(syncConnector).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      provider: 'quickbooks',
      fullSync: true,
      chunked: true,
      custody: 'mirrored',
    });

    await act(async () => {
      await result.current.connect('bloomerang', { custody: 'adopted' });
      await result.current.startChunkedSync('bloomerang');
    });
    expect(setConnectorCustody).toHaveBeenCalledWith('org-1', 'bloomerang', 'adopted');
    expect(syncConnector).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      provider: 'bloomerang',
      fullSync: true,
      chunked: true,
      custody: 'adopted',
    });
  });
});
