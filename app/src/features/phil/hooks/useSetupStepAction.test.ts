// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { PhilSetupStepBlock } from '@/types/philEnvelope';

const connectProviderMock = vi.fn();
const setStepStatusMock = vi.fn();

vi.mock('@api', () => ({
  integrationsApi: {
    connectProvider: (...args: unknown[]) => connectProviderMock(...args),
  },
  workspaceSetupApi: {
    setStepStatus: (...args: unknown[]) => setStepStatusMock(...args),
  },
}));

import { useSetupStepAction } from './useSetupStepAction';

const stepBlock: PhilSetupStepBlock = {
  kind: 'setup_step',
  stepKey: 'connect_quickbooks',
  ask: 'Connect QuickBooks Online',
  cost: 'credential',
  actionLabel: 'Connect QuickBooks',
  provider: 'quickbooks',
};

interface MockPopup {
  opener: unknown;
  close: ReturnType<typeof vi.fn>;
  location: { href: string };
}

function makeMockPopup(): MockPopup {
  return {
    opener: window,
    close: vi.fn(),
    location: { href: 'about:blank' },
  };
}

describe('useSetupStepAction', () => {
  beforeEach(() => {
    connectProviderMock.mockReset();
    setStepStatusMock.mockReset().mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('nulls tab.opener on the pre-opened popup before navigating to an external https authorize URL', async () => {
    const popup = makeMockPopup();
    let openerAtAssign: unknown = 'unset';
    Object.defineProperty(popup.location, 'href', {
      configurable: true,
      get: () => 'about:blank',
      set: () => {
        openerAtAssign = popup.opener;
      },
    });
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    connectProviderMock.mockResolvedValue({
      data: { url: 'https://appcenter.intuit.com/connect/oauth2?client_id=abc' },
      error: null,
    });

    const { result } = renderHook(() => useSetupStepAction({ nonprofitId: 'np-1' }));
    let ok = false;
    await act(async () => {
      ok = await result.current('primary', stepBlock);
    });

    expect(ok).toBe(true);
    expect(popup.opener).toBeNull();
    expect(openerAtAssign).toBeNull();
    expect(popup.close).not.toHaveBeenCalled();
    expect(setStepStatusMock).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      stepKey: 'connect_quickbooks',
      status: 'active',
    });
  });

  it('accepts a safe root-relative authorize path while still nulling tab.opener', async () => {
    const popup = makeMockPopup();
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    connectProviderMock.mockResolvedValue({
      data: { authUrl: '/integrations/callback?provider=quickbooks' },
      error: null,
    });

    const { result } = renderHook(() => useSetupStepAction({ nonprofitId: 'np-1' }));
    let ok = false;
    await act(async () => {
      ok = await result.current('primary', stepBlock);
    });

    expect(ok).toBe(true);
    expect(popup.opener).toBeNull();
    expect(popup.location.href).toBe('/integrations/callback?provider=quickbooks');
    expect(popup.close).not.toHaveBeenCalled();
  });

  it.each([
    'javascript:alert(document.cookie)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    '//evil.example/oauth',
    '/\\evil.example/oauth',
  ])('rejects unsafe authorize URL %s, closes popup, and leaves step pending', async (badUrl) => {
    const popup = makeMockPopup();
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    connectProviderMock.mockResolvedValue({
      data: { url: badUrl },
      error: null,
    });

    const { result } = renderHook(() => useSetupStepAction({ nonprofitId: 'np-1' }));
    let ok = true;
    await act(async () => {
      ok = await result.current('primary', stepBlock);
    });

    expect(ok).toBe(false);
    expect(popup.opener).toBeNull();
    expect(popup.location.href).toBe('about:blank');
    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(setStepStatusMock).not.toHaveBeenCalled();
  });
});
