import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ApiKeyConnect from './ApiKeyConnect';

const connectProvider = vi.fn();
const syncConnector = vi.fn();

vi.mock('@api', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    integrationsApi: {
      ...(actual.integrationsApi as object),
      connectProvider: (...a: unknown[]) => connectProvider(...a),
      syncConnector: (...a: unknown[]) => syncConnector(...a),
    },
  };
});

describe('ApiKeyConnect', () => {
  beforeEach(() => {
    connectProvider.mockReset().mockResolvedValue({ data: { status: 'connected' }, error: null });
    syncConnector.mockReset().mockResolvedValue({ data: {}, error: null });
  });

  const submit = () => fireEvent.click(screen.getByRole('button', { name: /Connect/i }));

  it('sends the pasted key under the param name the adapter destructures', async () => {
    render(<ApiKeyConnect provider="bloomerang" nonprofitId="org-1" />);
    fireEvent.change(screen.getByLabelText(/API key/i), { target: { value: 'bloom-key' } });
    submit();

    await waitFor(() =>
      expect(connectProvider).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        provider: 'bloomerang',
        apiKey: 'bloom-key',
      }),
    );
  });

  it('collects both Neon fields and blocks submit until both are present', async () => {
    render(<ApiKeyConnect provider="neoncrm" nonprofitId="org-1" />);
    const button = screen.getByRole('button', { name: /Connect/i });

    fireEvent.change(screen.getByLabelText(/API key/i), { target: { value: 'k' } });
    expect(button).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Organization ID/i), { target: { value: 'acme' } });
    expect(button).not.toBeDisabled();

    fireEvent.click(button);
    await waitFor(() =>
      expect(connectProvider).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        provider: 'neoncrm',
        orgId: 'acme',
        apiKey: 'k',
      }),
    );
  });

  it('kicks the first full sync without waiting for it', async () => {
    const onConnected = vi.fn();
    const onSuccess = vi.fn();
    // A pull that never settles must not hold the modal open.
    syncConnector.mockReturnValue(new Promise(() => {}));

    render(
      <ApiKeyConnect
        provider="kindful"
        nonprofitId="org-1"
        onConnected={onConnected}
        onSuccess={onSuccess}
      />,
    );
    fireEvent.change(screen.getByLabelText(/API token/i), { target: { value: 't' } });
    submit();

    await waitFor(() => expect(onConnected).toHaveBeenCalled());
    expect(onConnected).toHaveBeenCalledWith({ status: 'syncing' });
    expect(onSuccess).toHaveBeenCalledWith({ status: 'syncing' });
    expect(syncConnector).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      provider: 'kindful',
      fullSync: true,
      chunked: true,
      mode: 'full',
    });
  });

  it('connects Monday.com with API v2 token and hands off live queued porting metadata', async () => {
    const onConnected = vi.fn();
    syncConnector.mockResolvedValue({
      data: { queued: true, source_totals: { boards: 3, items: 420 } },
      error: null,
    });
    render(<ApiKeyConnect provider="monday" nonprofitId="org-1" onConnected={onConnected} />);
    expect(screen.getByRole('list')).toHaveTextContent('My Access Tokens');
    fireEvent.change(screen.getByLabelText(/API v2 token/i), { target: { value: 'mon_v2_tok' } });
    submit();

    await waitFor(() =>
      expect(connectProvider).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        provider: 'monday',
        apiKey: 'mon_v2_tok',
      }),
    );
    expect(syncConnector).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      provider: 'monday',
      fullSync: true,
      chunked: true,
      mode: 'full',
    });
    await waitFor(() =>
      expect(onConnected).toHaveBeenCalledWith({
        status: 'syncing',
        queued: true,
        source_totals: { boards: 3, items: 420 },
      }),
    );
  });

  it('connects Basic Auth spec providers like Donorbox with apiUser + apiKey and shows read-only key instruction', async () => {
    const onSuccess = vi.fn();
    syncConnector.mockResolvedValue({ data: { synced: { donations: 19 } }, error: null });
    render(<ApiKeyConnect provider="donorbox" nonprofitId="org-1" onSuccess={onSuccess} />);
    expect(screen.getByTestId('apikey-readonly-instruction')).toHaveTextContent(
      'read-only API key',
    );
    fireEvent.change(screen.getByLabelText(/Account email/i), { target: { value: 'a@b.org' } });
    fireEvent.change(screen.getByLabelText(/API key/i), { target: { value: 'dbx_k' } });
    submit();
    await waitFor(() =>
      expect(connectProvider).toHaveBeenCalledWith({
        nonprofitId: 'org-1',
        provider: 'donorbox',
        apiUser: 'a@b.org',
        apiKey: 'dbx_k',
      }),
    );
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ synced: { donations: 19 } }));
  });

  it('reports a rejected key and does NOT close or sync', async () => {
    // `@api` resolves rather than throws, so an unchecked await here would have
    // reported success on every rejected key.
    connectProvider.mockResolvedValue({ data: null, error: 'Invalid Bloomerang API Key' });
    const onConnected = vi.fn();

    render(<ApiKeyConnect provider="bloomerang" nonprofitId="org-1" onConnected={onConnected} />);
    fireEvent.change(screen.getByLabelText(/API key/i), { target: { value: 'wrong' } });
    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid Bloomerang API Key');
    expect(onConnected).not.toHaveBeenCalled();
    expect(syncConnector).not.toHaveBeenCalled();
  });

  it('walks the org to the credential before asking for it', () => {
    // Neon is the case the old copy got most wrong: it claimed a "Neon API keys"
    // page, when the key is a toggle on a user record and the org id is on a
    // different screen again. Both routes have to be on screen.
    render(<ApiKeyConnect provider="neoncrm" nonprofitId="org-1" />);

    const steps = screen.getByRole('list');
    expect(steps).toHaveTextContent('Organization Profile');
    expect(steps).toHaveTextContent('User Management');
    expect(screen.getByRole('link', { name: /Neon CRM authentication/i })).toHaveAttribute(
      'href',
      'https://developer.neoncrm.com/authentication/',
    );
  });

  it('says a DonorPerfect key has to be requested, rather than hunted for', () => {
    render(<ApiKeyConnect provider="donorperfect" nonprofitId="org-1" />);
    expect(screen.getByRole('region', { name: /request this from DonorPerfect/i })).toBeVisible();
  });

  it('lets someone check a pasted key instead of trusting a masked box', () => {
    render(<ApiKeyConnect provider="bloomerang" nonprofitId="org-1" />);
    const input = screen.getByLabelText(/API key/i);
    expect(input).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: /Show key/i }));
    expect(input).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: /Hide key/i }));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('renders nothing for a connector that does not take a pasted key', () => {
    const { container } = render(<ApiKeyConnect provider="salesforce" nonprofitId="org-1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('does not submit without a workspace', () => {
    render(<ApiKeyConnect provider="bloomerang" nonprofitId={null} />);
    fireEvent.change(screen.getByLabelText(/API key/i), { target: { value: 'k' } });
    expect(screen.getByRole('button', { name: /Connect/i })).toBeDisabled();
    expect(connectProvider).not.toHaveBeenCalled();
  });

  it('renders Submittable applicant intake callout that dispatches open-phil and calls onCancel', () => {
    const onCancel = vi.fn();
    const events: unknown[] = [];
    const listener = (e: Event) => events.push((e as CustomEvent).detail);
    window.addEventListener('open-phil', listener);

    render(<ApiKeyConnect provider="submittable" nonprofitId="org-1" onCancel={onCancel} />);
    expect(screen.getByTestId('submittable-applicant-intake-callout')).toBeInTheDocument();
    expect(screen.getByText('Grantmaker / funder organization API key')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('submittable-import-with-phil-btn'));
    expect(onCancel).toHaveBeenCalled();
    expect(events).toEqual([
      expect.objectContaining({
        modeKey: 'phil',
        sourceContext: expect.objectContaining({
          connectorIntake: expect.objectContaining({ key: 'submittable' }),
        }),
      }),
    ]);
    window.removeEventListener('open-phil', listener);
  });
});
