import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ConnectorVaultItem } from '@api/domains/connectorVaultApi';
import { ConnectorVaultPanel } from './ConnectorVaultPanel';

const m = vi.hoisted(() => ({
  getSummary: vi.fn(),
  test: vi.fn(),
  disc: vi.fn(),
  ok: vi.fn(),
  err: vi.fn(),
}));
vi.mock('@api/domains/connectorVaultApi', () => ({
  connectorVaultApi: {
    getConnectorVaultSummary: m.getSummary,
    testConnector: m.test,
    disconnectWithOptions: m.disc,
  },
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ info: vi.fn(), warning: vi.fn(), success: m.ok, error: m.err }),
}));

const s1 = { contactsCount: 12, donationsCount: 42, donationsTotalAmount: 12500, grantsCount: 3 };
const m1 = { mappedFields: { donations: ['donor_name'] }, unmappedFields: {} };
const rs = ['Gift $250', 'Gift $500', 'Sample 3', 'Hidden 4'];
const sees = { ...s1, ...m1, transactionsCount: 45, recentSamples: rs };
const z = { contactsCount: 0, donationsCount: 0, donationsTotalAmount: 0, grantsCount: 0 };
const zm = { transactionsCount: 0, mappedFields: {}, unmappedFields: {}, recentSamples: [] };
const zero = { ...z, ...zm };
const f1 = { authType: 'api_key', status: 'connected', keyHint: '••••89ab', keyAddedBy: 'a@b.org' };
const f2 = { accessScope: 'read_only' as const, syncIntervalMinutes: 15, verificationReason: 'OK' };
const f3 = { verificationState: 'verified' as const, keyAddedAt: '2026-08-01T10:00:00Z' };
const f4 = { lastVerifiedAt: '2026-08-05T10:00:00Z', lastSyncedAt: '2026-08-06T12:00:00Z' };
const base = { ...f1, ...f2, ...f3, ...f4, whatPhilSees: sees };
const mk = (p: string, o: Partial<ConnectorVaultItem> = {}): ConnectorVaultItem => ({
  connectorId: `c-${p}`,
  provider: p,
  allowedHost: `api.${p}.com`,
  ...base,
  ...o,
});
const fv = { status: 'error', keyHint: '••••12cd', verificationState: 'failed' as const };
const fm = { ...fv, verificationReason: 'Unauthorized (401).', whatPhilSees: zero };
const fail = mk('bloomerang', fm);
const air = 'Encrypted API keys stay inside server-side Vault storage.';
const SUM = { airgapStatement: air, items: [mk('zeffy'), fail] };
const d0 = '200 OK from api.zeffy.com';
const step = { id: 'live_auth', label: 'Live API auth', passed: true, detail: d0 };
const okSt = (ok: boolean) => ({ operational: ok, verificationState: ok ? 'verified' : 'failed' });
const tRes = (provider: string, ok: boolean, reason: string, steps = [step]) => ({
  provider,
  ...okSt(ok),
  testedAt: '2026-08-06T12:30:00Z',
  reason,
  steps,
});
const click = (id: string) => fireEvent.click(screen.getByTestId(id));
const has = (id: string, txt: string) => expect(screen.getByTestId(id)).toHaveTextContent(txt);
const find = (id: string) => screen.findByTestId(id);
const q = (id: string) => screen.getByTestId(id);

describe('ConnectorVaultPanel', () => {
  beforeEach(() => {
    m.getSummary.mockReset().mockResolvedValue(SUM);
    m.test.mockReset().mockResolvedValue(tRes('zeffy', true, 'OK'));
    m.disc.mockReset().mockResolvedValue({ success: true, provider: 'zeffy' });
    [m.ok, m.err].forEach((fn) => fn.mockReset());
  });

  it('handles states, What Phil Sees, live test, and admin purge confirmation', async () => {
    m.getSummary.mockReturnValueOnce(new Promise(() => {}));
    const { rerender } = render(<ConnectorVaultPanel nonprofitId="np_1" />);
    expect(q('connector-vault-loading')).toBeInTheDocument();
    m.getSummary.mockRejectedValueOnce(new Error('Vault unavailable'));
    rerender(<ConnectorVaultPanel nonprofitId="np_2" />);
    expect(await find('connector-vault-error')).toHaveTextContent('Vault unavailable');
    m.getSummary.mockResolvedValueOnce({ airgapStatement: 'Vault', items: [] });
    click('connector-vault-retry-btn');
    expect(await find('connector-vault-empty')).toHaveTextContent(
      'never reach your browser or Phil',
    );

    const [onChanged, onRotateKey] = [vi.fn(), vi.fn()];
    const ro = { nonprofitId: 'np_1', isAdmin: false, onChanged, onRotateKey };
    rerender(<ConnectorVaultPanel {...ro} />);
    expect(await find('connector-vault-airgap')).toHaveTextContent('server-side Vault storage');
    has('vault-item-zeffy', '••••89ab');
    has('vault-badge-zeffy', '✓ Operational');
    has('vault-badge-bloomerang', '! Not operational');
    has('vault-phil-sees-zeffy', '42 ($12,500)');
    expect(q('vault-phil-sees-zeffy')).not.toHaveTextContent('Hidden 4');
    has('vault-phil-sees-bloomerang', 'No records synced yet');
    expect(screen.queryByTestId('vault-rotate-btn-zeffy')).toBeNull();

    click('vault-test-btn-zeffy');
    await waitFor(() => expect(m.test).toHaveBeenCalledWith('np_1', 'zeffy'));
    expect(await find('vault-test-steps-zeffy')).toHaveTextContent('200 OK from api.zeffy.com');
    expect(m.ok).toHaveBeenCalledWith('Zeffy connection check passed.');
    expect(onChanged).toHaveBeenCalled();

    m.test.mockResolvedValueOnce(tRes('bloomerang', false, 'API key expired.', []));
    click('vault-test-btn-bloomerang');
    await waitFor(() => expect(m.err).toHaveBeenCalledWith('API key expired.'));

    rerender(<ConnectorVaultPanel nonprofitId="np_1" isAdmin={true} onRotateKey={onRotateKey} />);
    click('vault-rotate-btn-zeffy');
    expect(onRotateKey).toHaveBeenCalledWith('zeffy');
    click('vault-disconnect-keep-btn-zeffy');
    const chk = (p: boolean) =>
      expect(m.disc).toHaveBeenCalledWith('np_1', 'zeffy', { purgeSyncedRecords: p });
    await waitFor(() => chk(false));
    click('vault-disconnect-purge-btn-zeffy');
    expect(m.disc).toHaveBeenCalledTimes(1);
    click('vault-purge-confirm-btn-zeffy');
    await waitFor(() => chk(true));
    expect(m.ok).toHaveBeenCalledWith('Zeffy disconnected and synced records removed.');
  });
});
