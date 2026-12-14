import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchIntegrationConnectLaunch } from '@features/phil';
import { PHIL_CONNECT_CONFIRMED_EVENT, type PhilConnectConfirmation } from './useConnectLauncher';
import { PhilConnectHost } from './PhilConnectHost';

const previewModelIntake = vi.fn();
const commitCanonicalIntake = vi.fn();
const getConnectorStatus = vi.fn();

vi.mock('@api', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    integrationsApi: {
      ...(actual.integrationsApi as object),
      previewModelIntake: (...a: unknown[]) => previewModelIntake(...a),
      commitCanonicalIntake: (...a: unknown[]) => commitCanonicalIntake(...a),
      getConnectorStatus: (...a: unknown[]) => getConnectorStatus(...a),
    },
  };
});

vi.mock('@components/ui/AlertDialog', () => ({ useAlertDialog: () => vi.fn() }));
vi.mock('../PlaidLink', () => ({
  default: () => <div data-testid="plaid-link" />,
}));
vi.mock('../LGLConnect', () => ({ default: () => <div data-testid="lgl-connect" /> }));

describe('InlineCatalogIntakeModal inside PhilConnectHost', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getConnectorStatus.mockResolvedValue({ data: null, error: null });
    previewModelIntake.mockResolvedValue({
      data: {
        matchedAuthoredProfile: true,
        profileLabel: 'Keela',
        matchedProfileKey: 'keela',
        provenance: 'canonical_profile',
        requiresHumanConfirmation: false,
        proposedProfile: {
          rules: [
            { sourceHeader: 'first_name', canonicalField: 'donor.first_name' },
            { sourceHeader: 'email', canonicalField: 'donor.email' },
            { sourceHeader: 'amount', canonicalField: 'transaction.amount' },
          ],
        },
        unmappedHeaders: ['internal_memo'],
      },
      error: null,
    });
    commitCanonicalIntake.mockResolvedValue({
      data: {
        syncRunId: 'run-keela-77',
        persisted: true,
        persistedRowCount: 2,
        counts: { contacts: 2, donations: 2 },
      },
      error: null,
    });
  });

  it('opens inline intake for any catalog import connector, previews mappings for review, and commits on confirmation', async () => {
    const onConfirmConnection = vi.fn();
    const confirmedEvents: PhilConnectConfirmation[] = [];
    const onEvt = (e: Event) => {
      confirmedEvents.push((e as CustomEvent<PhilConnectConfirmation>).detail);
    };
    window.addEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onEvt);

    try {
      render(<PhilConnectHost nonprofitId="np_1" onConfirmConnection={onConfirmConnection} />);

      let handled = false;
      act(() => {
        handled = dispatchIntegrationConnectLaunch('Keela');
      });
      expect(handled).toBe(true);
      expect(screen.getByTestId('inline-catalog-intake-modal')).toBeInTheDocument();
      expect(screen.getByText(/Import from Keela/i)).toBeInTheDocument();

      const csvContent =
        'first_name,email,amount,internal_memo\nMaya,maya@example.org,250,vip\nLeo,leo@example.org,100,note\n';
      const file = new File([csvContent], 'keela-export.csv', { type: 'text/csv' });
      Object.defineProperty(file, 'text', {
        value: () => Promise.resolve(csvContent),
      });

      const fileInput = screen.getByTestId('inline-catalog-csv-input');
      await act(async () => {
        fireEvent.change(fileInput, { target: { files: [file] } });
      });

      await waitFor(() => {
        expect(previewModelIntake).toHaveBeenCalledWith(
          expect.objectContaining({
            nonprofitId: 'np_1',
            headers: ['first_name', 'email', 'amount', 'internal_memo'],
          }),
        );
      });

      // Editable review step before persistence (never auto-commits without explicit user confirmation).
      expect(commitCanonicalIntake).not.toHaveBeenCalled();
      expect(screen.getByTestId('inline-catalog-mapping-review')).toBeInTheDocument();

      // User explicitly confirms import.
      const confirmBtn = screen.getByTestId('inline-catalog-confirm-import');
      await act(async () => {
        fireEvent.click(confirmBtn);
      });

      await waitFor(() => {
        expect(commitCanonicalIntake).toHaveBeenCalledWith(
          expect.objectContaining({
            nonprofitId: 'np_1',
            provider: 'keela',
            headers: ['first_name', 'email', 'amount', 'internal_memo'],
          }),
        );
        expect(onConfirmConnection).toHaveBeenCalledOnce();
      });

      const confirmation = onConfirmConnection.mock.calls[0][0] as PhilConnectConfirmation;
      expect(confirmation.provider).toBe('keela');
      expect(confirmation.status).toBe('synced');
      expect(confirmation.totalSynced).toBe(4);
      expect(confirmedEvents.some((c) => c.provider === 'keela' && c.status === 'synced')).toBe(
        true,
      );
    } finally {
      window.removeEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onEvt);
    }
  });
});
