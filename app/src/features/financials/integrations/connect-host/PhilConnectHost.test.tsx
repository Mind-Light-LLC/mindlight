import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act, fireEvent, waitFor } from '@testing-library/react';
import {
  PHIL_LAUNCH_INTEGRATION_EVENT,
  PHIL_UI_ACTION_EVENT,
  dispatchIntegrationConnectLaunch,
} from '@features/phil';
import { PHIL_CONNECT_CONFIRMED_EVENT, type PhilConnectConfirmation } from './useConnectLauncher';
import {
  PHIL_MINIMIZE_TO_CAPSULE_EVENT,
  PhilConnectHost,
  type PhilMinimizeToCapsuleDetail,
} from './PhilConnectHost';
import { clearCsvPortProgress, publishCsvPortProgress } from '../csvPortProgressStore';

/**
 * The whole point of the host. Phil's connect button reads a `handled` flag back
 * off the event to decide whether to fall through to the Settings hand-off, and
 * for a year the only listener lived inside the finance Connections tab. So the
 * button silently did nothing from every other screen and still reported success.
 *
 * These assert the property that fixes it: something answers Phil with NO finance
 * tab rendered anywhere.
 */

const quickbooksAuth = vi.fn();
const connectProvider = vi.fn();
const syncConnector = vi.fn();
const getConnectorStatus = vi.fn();
const createStripeConnectAccount = vi.fn();

// A PARTIAL mock: @features/phil imports other readers from this same barrel, so
// replacing it wholesale breaks the resolver under test.
vi.mock('@api', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    integrationsApi: {
      ...(actual.integrationsApi as object),
      quickbooksAuth: (...a: unknown[]) => quickbooksAuth(...a),
      connectProvider: (...a: unknown[]) => connectProvider(...a),
      syncConnector: (...a: unknown[]) => syncConnector(...a),
      getConnectorStatus: (...a: unknown[]) => getConnectorStatus(...a),
      salesforceAuth: vi.fn().mockResolvedValue({ data: null }),
    },
    financialsApi: {
      ...(actual.financialsApi as object),
      createStripeConnectAccount: (...a: unknown[]) => createStripeConnectAccount(...a),
    },
  };
});

vi.mock('@components/ui/AlertDialog', () => ({ useAlertDialog: () => vi.fn() }));
vi.mock('../PlaidLink', () => ({
  default: () => <div data-testid="plaid-link" />,
}));
vi.mock('../LGLConnect', () => ({ default: () => <div data-testid="lgl-connect" /> }));

describe('PhilConnectHost answers Phil with no finance tab mounted', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    quickbooksAuth.mockResolvedValue({ data: { url: null } });
    connectProvider.mockResolvedValue({ error: null });
    syncConnector.mockResolvedValue({ data: {}, error: null });
    getConnectorStatus.mockResolvedValue({ data: null, error: null });
  });

  it('nothing answers when the host is absent, so the fallback still runs', () => {
    // The pre-fix world, asserted so the test below is not vacuously true.
    expect(dispatchIntegrationConnectLaunch('quickbooks')).toBe(false);
  });

  it('acknowledges a launch once mounted', () => {
    render(<PhilConnectHost nonprofitId="np_1" />);
    expect(dispatchIntegrationConnectLaunch('quickbooks')).toBe(true);
    expect(quickbooksAuth).toHaveBeenCalledOnce();
  });

  it('routes a fuzzy provider name through the same resolver Phil uses', () => {
    render(<PhilConnectHost nonprofitId="np_1" />);
    // Phil speaks in prose, so "Raiser's Edge" has to reach blackbaud.
    expect(dispatchIntegrationConnectLaunch("Raiser's Edge")).toBe(true);
    expect(connectProvider).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'blackbaud' }),
    );
  });

  it('still refuses a provider it cannot resolve, rather than claiming success', () => {
    render(<PhilConnectHost nonprofitId="np_1" />);
    expect(dispatchIntegrationConnectLaunch('some-crm-we-do-not-support')).toBe(false);
  });

  it('renders nothing until a flow needs UI', () => {
    const { container } = render(<PhilConnectHost nonprofitId="np_1" />);
    expect(container.textContent).toBe('');
  });

  it('opens the Plaid modal in place, because a bank is not a redirect', () => {
    const { getByTestId } = render(<PhilConnectHost nonprofitId="np_1" />);
    let handled = false;
    // act() so the setState the listener fires is flushed before we look.
    act(() => {
      handled = dispatchIntegrationConnectLaunch('bank');
    });
    expect(handled).toBe(true);
    expect(getByTestId('plaid-link')).toBeTruthy();
  });

  it('refuses a sandbox tenant instead of reaching a live provider', () => {
    render(<PhilConnectHost nonprofitId="mind-light-test-nonprofit" />);
    // Still acknowledged: the host DID handle it, by declining. Reporting false
    // here would send Phil to a Settings fallback that is equally locked.
    expect(dispatchIntegrationConnectLaunch('quickbooks')).toBe(true);
    expect(quickbooksAuth).not.toHaveBeenCalled();
  });

  it('closes on Escape, because a modal a keyboard cannot dismiss is a trap', () => {
    const { getByTestId, queryByTestId } = render(<PhilConnectHost nonprofitId="np_1" />);
    act(() => {
      dispatchIntegrationConnectLaunch('plaid');
    });
    expect(getByTestId('plaid-link')).toBeTruthy();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(queryByTestId('plaid-link')).toBeNull();
  });

  it('gives the modal a dialog role and the scrim none', () => {
    const { getByRole, container } = render(<PhilConnectHost nonprofitId="np_1" />);
    act(() => {
      dispatchIntegrationConnectLaunch('plaid');
    });
    expect(getByRole('dialog').getAttribute('aria-modal')).toBe('true');
    // The scrim is a pointer convenience; it must not become a tab stop.
    expect(container.firstElementChild?.getAttribute('role')).toBe('presentation');
  });

  /**
   * The four pasted-key connectors. Until 2026-08-12 Phil could not open these
   * at all: the launcher raised a warning telling the user to email us, so four
   * finished adapters were unreachable from every screen including the chat.
   */
  it.each(['bloomerang', 'donorperfect', 'kindful', 'neoncrm'])(
    'opens the %s key form from anywhere, with no finance tab mounted',
    (provider) => {
      render(<PhilConnectHost nonprofitId="np_1" />);
      let handled = false;
      act(() => {
        handled = dispatchIntegrationConnectLaunch(provider);
      });

      expect(handled).toBe(true);
      // The form collects the credential; the server call happens on submit, so
      // acknowledging the launch must NOT have called connect yet.
      expect(connectProvider).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain('Connect');
    },
  );

  it('the key form closes on Escape', () => {
    render(<PhilConnectHost nonprofitId="np_1" />);
    act(() => {
      dispatchIntegrationConnectLaunch('bloomerang');
    });
    expect(document.body.textContent).toContain('Bloomerang');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(document.body.textContent).not.toContain('Bloomerang');
  });

  it('emits a grounded Bloomerang confirmation with synced counts and Donor Directory link on connect', async () => {
    getConnectorStatus.mockResolvedValue({
      data: {
        connections: [
          {
            provider: 'bloomerang',
            status: 'connected',
            latest_run: {
              status: 'completed',
              synced_totals: { constituents: 112, gifts: 245 },
            },
          },
        ],
      },
      error: null,
    });

    const onConfirmConnection = vi.fn();
    const confirmedEvents: PhilConnectConfirmation[] = [];
    const onConfirmedEvent = (e: Event) => {
      confirmedEvents.push((e as CustomEvent<PhilConnectConfirmation>).detail);
    };
    window.addEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onConfirmedEvent);

    const { getByTestId, getByRole } = render(
      <PhilConnectHost nonprofitId="np_1" onConfirmConnection={onConfirmConnection} />,
    );

    act(() => {
      dispatchIntegrationConnectLaunch('bloomerang');
    });

    const input = document.getElementById('apikey-field-apiKey') as HTMLInputElement;
    expect(input).toBeTruthy();
    await act(async () => {
      fireEvent.change(input, { target: { value: 'blm_live_key_12345' } });
    });

    const form = input.closest('form');
    expect(form).toBeTruthy();
    await act(async () => {
      fireEvent.submit(form!);
    });

    await waitFor(() => {
      expect(onConfirmConnection).toHaveBeenCalledOnce();
    });

    window.removeEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onConfirmedEvent);

    const confirmation = onConfirmConnection.mock.calls[0][0] as PhilConnectConfirmation;
    expect(confirmation.provider).toBe('bloomerang');
    expect(confirmation.status).toBe('synced');
    expect(confirmation.message).toBe(
      'Bloomerang connected. Synced 112 constituents and 245 gifts. [Open Donor Directory](/dashboard/donors/directory)',
    );
    expect(confirmedEvents).toHaveLength(1);
    expect(confirmedEvents[0]).toEqual(confirmation);

    const banner = getByTestId('phil-connect-confirmation');
    expect(banner.textContent).toContain(
      'Bloomerang connected. Synced 112 constituents and 245 gifts.',
    );

    const link = getByRole('link', { name: 'Open Donor Directory' });
    expect(link.getAttribute('href')).toBe('/dashboard/donors/directory');

    const uiActions: Array<Record<string, unknown>> = [];
    const onUiAction = (e: Event) => {
      uiActions.push((e as CustomEvent<Record<string, unknown>>).detail);
    };
    window.addEventListener(PHIL_UI_ACTION_EVENT, onUiAction);
    act(() => {
      fireEvent.click(link);
    });
    window.removeEventListener(PHIL_UI_ACTION_EVENT, onUiAction);

    expect(uiActions).toContainEqual(
      expect.objectContaining({
        action: expect.objectContaining({ type: 'navigate_mode', modeKey: 'donors:directory' }),
      }),
    );
  });

  it('emits a grounded QuickBooks confirmation with synced counts and Finance view link', async () => {
    const onConfirmConnection = vi.fn();
    const onLaunchConfirmed = vi.fn();

    const { getByTestId, getByRole } = render(
      <PhilConnectHost nonprofitId="np_1" onConfirmConnection={onConfirmConnection} />,
    );

    await act(async () => {
      window.dispatchEvent(
        new CustomEvent(PHIL_LAUNCH_INTEGRATION_EVENT, {
          detail: {
            provider: 'quickbooks',
            handled: false,
            syncSummary: { synced: { transactions: 73, accounts: 4 } },
            onConfirmed: onLaunchConfirmed,
          },
        }),
      );
    });

    await waitFor(() => {
      expect(onConfirmConnection).toHaveBeenCalledOnce();
    });

    const confirmation = onConfirmConnection.mock.calls[0][0] as PhilConnectConfirmation;
    expect(confirmation.provider).toBe('quickbooks');
    expect(confirmation.status).toBe('synced');
    expect(confirmation.message).toBe(
      'QuickBooks connected. Synced 73 transactions and 4 accounts. [Open Finance view](/dashboard/financials)',
    );
    expect(onLaunchConfirmed).toHaveBeenCalledWith(confirmation);

    const banner = getByTestId('phil-connect-confirmation');
    expect(banner.textContent).toContain(
      'QuickBooks connected. Synced 73 transactions and 4 accounts.',
    );

    const link = getByRole('link', { name: 'Open Finance view' });
    expect(link.getAttribute('href')).toBe('/dashboard/financials');

    const uiActions: Array<Record<string, unknown>> = [];
    const onUiAction = (e: Event) => {
      uiActions.push((e as CustomEvent<Record<string, unknown>>).detail);
    };
    window.addEventListener(PHIL_UI_ACTION_EVENT, onUiAction);
    act(() => {
      fireEvent.click(link);
    });
    window.removeEventListener(PHIL_UI_ACTION_EVENT, onUiAction);

    expect(uiActions).toContainEqual(
      expect.objectContaining({
        action: expect.objectContaining({ type: 'navigate_mode', modeKey: 'financials' }),
      }),
    );
  });

  it('surfaces the minimized Porting Capsule on ml-phil-minimize-to-capsule and polls live progress until reconciled', async () => {
    vi.useFakeTimers();
    try {
      getConnectorStatus
        .mockResolvedValueOnce({
          data: {
            connection: {
              provider: 'monday',
              status: 'syncing',
              latest_run: {
                id: 'run_1',
                status: 'running',
                source_totals: { items: 480 },
                synced_totals: { items: 240 },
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
                id: 'run_1',
                status: 'completed',
                source_totals: { items: 480 },
                synced_totals: { items: 480 },
              },
            },
          },
          error: null,
        });

      const { getByTestId, getByLabelText, queryByTestId } = render(
        <PhilConnectHost nonprofitId="np_1" />,
      );

      await act(async () => {
        window.dispatchEvent(
          new CustomEvent<PhilMinimizeToCapsuleDetail>(PHIL_MINIMIZE_TO_CAPSULE_EVENT, {
            detail: { provider: 'monday', providerName: 'Monday.com', synced: 120, total: 480 },
          }),
        );
      });

      const capsule = getByTestId('phil-connect-confirmation');
      expect(capsule.getAttribute('role')).toBe('status');
      expect(capsule.getAttribute('aria-live')).toBe('polite');
      expect(capsule.textContent).toContain('Porting Monday.com · 120 / 480 (25%)');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2500);
      });
      expect(getConnectorStatus).toHaveBeenCalledWith('np_1', 'monday');
      expect(getByTestId('phil-connect-confirmation').textContent).toContain(
        'Porting Monday.com · 240 / 480 (50%)',
      );

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2500);
      });
      expect(getByTestId('phil-connect-confirmation').textContent).toContain(
        'Monday.com connected. Synced 480 items.',
      );

      act(() => {
        fireEvent.click(getByLabelText('Dismiss connection confirmation'));
      });
      expect(queryByTestId('phil-connect-confirmation')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('lights up PortingCapsuleBanner automatically when chunkedCsvPort publishes progress', () => {
    clearCsvPortProgress();
    const { getByTestId, getByLabelText, queryByTestId } = render(
      <PhilConnectHost nonprofitId="np_1" />,
    );

    act(() => {
      publishCsvPortProgress({
        provider: 'paypal',
        providerName: 'PayPal',
        status: 'running',
        rowsProcessed: 12000,
        totalRows: 60000,
        sliceIndex: 6,
        totalSlices: 30,
        quarantinedCount: 0,
        custody: 'mirrored',
      });
    });

    const capsule = getByTestId('phil-connect-confirmation');
    expect(capsule.textContent).toContain('Porting PayPal · 12000 / 60000 (20%) · Slice 6/30');

    act(() => {
      publishCsvPortProgress({
        provider: 'paypal',
        providerName: 'PayPal',
        status: 'validated_preview_only',
        persisted: false,
        persistedRowCount: 0,
        rowsProcessed: 60000,
        totalRows: 60000,
        sliceIndex: 30,
        totalSlices: 30,
        quarantinedCount: 0,
      });
    });
    expect(getByTestId('phil-connect-confirmation').textContent).toContain(
      'PayPal export validated against the canonical schema (preview only, no rows written yet).',
    );

    act(() => {
      fireEvent.click(getByLabelText('Dismiss connection confirmation'));
    });
    expect(queryByTestId('phil-connect-confirmation')).toBeNull();
  });
});
