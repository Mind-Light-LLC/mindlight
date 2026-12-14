import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';

import { PhilSetupLadderProgressMount } from './PhilSetupLadderProgressMount';

/**
 * The gap this pins: `usePhilOnboardingProgress` was built and tested but never
 * exported and never mounted, so nothing in the product noticed a connect
 * finishing. A credential rung therefore stayed `active` forever, and Phil went
 * on asking for a connection the org had already made.
 *
 * `setupStepKeyForConnector` is the REAL implementation here (only the two
 * network-touching members of `@api` are faked), so this exercises the actual
 * provider-to-rung mapping rather than a restatement of it.
 */
const { getNormalizedConnectorStatus, setStepStatus } = vi.hoisted(() => ({
  getNormalizedConnectorStatus: vi.fn(),
  setStepStatus: vi.fn(),
}));

vi.mock('@api', async () => {
  const actual = await vi.importActual<typeof import('../../api/domains/workspaceSetupTypes')>(
    '../../api/domains/workspaceSetupTypes',
  );
  return {
    setupStepKeyForConnector: actual.setupStepKeyForConnector,
    integrationsApi: { getNormalizedConnectorStatus },
    workspaceSetupApi: { setStepStatus },
  };
});

/** One entry shaped as `getNormalizedConnectorStatus` returns it. */
function connector(provider: string, status: string) {
  return {
    provider,
    status,
    lastSyncedAt: null,
    errorCount: 0,
    warningCount: 0,
    connected: status === 'connected',
  };
}

describe('PhilSetupLadderProgressMount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setStepStatus.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('closes the matching rung when a provider becomes connected', async () => {
    getNormalizedConnectorStatus.mockResolvedValue([connector('plaid', 'connected')]);
    render(<PhilSetupLadderProgressMount nonprofitId="org-1" />);

    await waitFor(() => expect(setStepStatus).toHaveBeenCalledTimes(1));
    expect(setStepStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-1',
        stepKey: 'connect_bank',
        status: 'done',
      }),
    );
  });

  it('records how the rung closed, so the row says who settled it', async () => {
    getNormalizedConnectorStatus.mockResolvedValue([connector('quickbooks', 'syncing')]);
    render(<PhilSetupLadderProgressMount nonprofitId="org-1" />);

    await waitFor(() => expect(setStepStatus).toHaveBeenCalledTimes(1));
    expect(setStepStatus.mock.calls[0][0]).toMatchObject({
      stepKey: 'connect_accounting',
      detail: { closed_by: 'connector_status', provider: 'quickbooks' },
    });
  });

  it('writes nothing for a provider that settles no rung', async () => {
    getNormalizedConnectorStatus.mockResolvedValue([connector('mailchimp', 'connected')]);
    render(<PhilSetupLadderProgressMount nonprofitId="org-1" />);

    await waitFor(() => expect(getNormalizedConnectorStatus).toHaveBeenCalled());
    await Promise.resolve();
    expect(setStepStatus).not.toHaveBeenCalled();
  });

  it('writes nothing for a transition that is not a connection', async () => {
    getNormalizedConnectorStatus.mockResolvedValue([connector('plaid', 'error')]);
    render(<PhilSetupLadderProgressMount nonprofitId="org-1" />);

    await waitFor(() => expect(getNormalizedConnectorStatus).toHaveBeenCalled());
    await Promise.resolve();
    expect(setStepStatus).not.toHaveBeenCalled();
  });

  it('does not poll at all without an org', async () => {
    render(<PhilSetupLadderProgressMount nonprofitId={null} />);
    await Promise.resolve();
    expect(getNormalizedConnectorStatus).not.toHaveBeenCalled();
    expect(setStepStatus).not.toHaveBeenCalled();
  });

  /**
   * `@api` resolves rather than rejecting on a failed write, so a bare await
   * would read as success. The mount destructures `error` and says so out loud
   * instead of leaving the rung silently open.
   */
  it('warns rather than swallowing a rejected write', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setStepStatus.mockResolvedValue({ error: new Error('rls denied') });
    getNormalizedConnectorStatus.mockResolvedValue([connector('stripe', 'connected')]);
    render(<PhilSetupLadderProgressMount nonprofitId="org-1" />);

    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(String(warn.mock.calls[0][0])).toContain('enable_giving');
  });
});
