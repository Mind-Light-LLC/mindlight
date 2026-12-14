import React from 'react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { VerifyWalletPassPage } from './VerifyWalletPassPage';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/verify/pass/:platform/:serial" element={<VerifyWalletPassPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('VerifyWalletPassPage', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders active sanitized pass card, live QR code, and opens accessible save modal', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          serial: 'mlp_slfhc_maria_01',
          platform: 'apple',
          status: 'active',
          organizationName: 'San Lorenzo Family Help Center',
          holderName: 'Maria G.',
          incomeBand: 'Extremely Low Income (<= 30% AMI)',
          householdSize: 4,
          programs: ['Mobile Pantry', 'Food Distribution'],
          goodThrough: '2027-06-30',
          opaquePassToken: 'abcdef0123456789abcdef0123456789',
          applePkpassConfigured: false,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ) as unknown as typeof fetch;

    renderAt('/verify/pass/apple/mlp_slfhc_maria_01');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Maria G.' })).toBeInTheDocument();
    });
    expect(screen.getByText('San Lorenzo Family Help Center')).toBeInTheDocument();
    expect(screen.getByText('VERIFIED ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('4 members')).toBeInTheDocument();
    expect(screen.getByText('mlp_slfhc_maria_01')).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /Save Pass to iPhone \/ Apple Wallet/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    expect(screen.getByText(/Add to Home Screen/i)).toBeInTheDocument();
  });

  it('hides scannable QR code when a pass has been revoked', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          serial: 'mlp_revoked_99',
          platform: 'apple',
          status: 'revoked',
          organizationName: 'San Lorenzo Family Help Center',
          holderName: 'Carlos R.',
          incomeBand: 'Low Income',
          householdSize: 2,
          programs: ['Food Distribution'],
          goodThrough: '2027-06-30',
          opaquePassToken: 'deadbeef',
          applePkpassConfigured: false,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ) as unknown as typeof fetch;

    renderAt('/verify/pass/apple/mlp_revoked_99');

    await waitFor(() => {
      expect(screen.getByText('PASS REVOKED')).toBeInTheDocument();
    });
    expect(screen.getByText(/Walk-up QR check-in is disabled/i)).toBeInTheDocument();
    expect(screen.queryByText('mlp_revoked_99')).not.toBeInTheDocument();
  });

  it('renders privacy-protected notice when household is confidential (HTTP 403)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: false, error: 'confidential_case_no_wallet_pass' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch;

    renderAt('/verify/pass/apple/mlp_protected_02');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Protected Household Record' }),
      ).toBeInTheDocument();
    });
  });
});
