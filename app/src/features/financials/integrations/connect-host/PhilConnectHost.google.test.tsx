import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { PHIL_LAUNCH_INTEGRATION_EVENT } from '@features/phil';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { PhilConnectHost } from './PhilConnectHost';

const gwsMocks = vi.hoisted(() => ({
  checkGoogleConnection: vi.fn(),
  listGmailMessages: vi.fn(),
  listGoogleFiles: vi.fn(),
}));

vi.mock('@api/domains/googleWorkspace', () => ({
  default: {
    checkGoogleConnection: gwsMocks.checkGoogleConnection,
    listGmailMessages: gwsMocks.listGmailMessages,
    listGoogleFiles: gwsMocks.listGoogleFiles,
  },
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));
vi.mock('@components/ui/AlertDialog', () => ({ useAlertDialog: () => vi.fn() }));

describe('PhilConnectHost Google Workspace routing', () => {
  beforeEach(() => {
    resetOverlayRuntime();
    vi.clearAllMocks();
    gwsMocks.checkGoogleConnection.mockResolvedValue({
      connected: true,
      google_email: 'team@nonprofit.org',
    });
    gwsMocks.listGmailMessages.mockResolvedValue({ gmailScopeGranted: true, messages: [] });
    gwsMocks.listGoogleFiles.mockResolvedValue({ files: [] });
  });

  it.each([
    ['gmail', 'Gmail Updates'],
    ['google_docs', 'Google Docs'],
    ['google_sheets', 'Google Sheets'],
    ['googledrive', 'Gmail Updates'],
    ['google_workspace', 'Gmail Updates'],
  ] as const)(
    'opens GoogleWorkspaceSyncModal on %s instead of CSV intake modal with %s selected',
    async (provider, expectedTabLabel) => {
      const { unmount } = render(<PhilConnectHost nonprofitId="np-1" />);

      act(() => {
        window.dispatchEvent(
          new CustomEvent(PHIL_LAUNCH_INTEGRATION_EVENT, {
            detail: { provider, label: provider, handled: false },
          }),
        );
      });

      expect(await screen.findByTestId('google-workspace-sync-modal')).toBeInTheDocument();
      expect(screen.queryByTestId('inline-catalog-intake-modal')).toBeNull();
      const tab = await screen.findByRole('tab', { name: expectedTabLabel });
      expect(tab).toHaveAttribute('aria-selected', 'true');
      unmount();
    },
  );
});
