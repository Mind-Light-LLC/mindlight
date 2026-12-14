import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import type { VerificationAttestationRow } from '@api/domains/verificationPublic';
import { VerificationAttestationTable } from './VerificationAttestationTable';

const rows: VerificationAttestationRow[] = Array.from({ length: 30 }, (_, i) => ({
  id: `a${i + 1}`,
  claim_type: 'ein',
  claim_value: { ein: '12-3456789' },
  source: 'irs_bmf',
  source_version: `v${String(i + 1).padStart(2, '0')}`,
  source_url: null,
  checked_at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
  expires_at: null,
  signature: 'sig',
  signing_key_id: 'key-1',
}));

const versions = () => screen.getAllByText(/^Snapshot: v\d\d$/).map((el) => el.textContent);

describe('VerificationAttestationTable', () => {
  it('pages the ledger through the kit', async () => {
    const user = userEvent.setup();
    render(<VerificationAttestationTable rows={rows} signingKey={null} />);
    expect(versions()).toHaveLength(25);
    expect(screen.getByText('Showing 1 to 25 of 30 attestations')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(versions()).toHaveLength(5);
    expect(versions()[0]).toBe('Snapshot: v26');
  });

  it('sorts by checked date newest-first and leaves the signature column unsortable', async () => {
    const user = userEvent.setup();
    render(<VerificationAttestationTable rows={rows} signingKey={null} />);
    expect(versions()[0]).toBe('Snapshot: v01');
    await user.click(screen.getByRole('button', { name: 'Checked' }));
    expect(versions()[0]).toBe('Snapshot: v30');
    const checked = screen
      .getAllByRole('columnheader')
      .find((h) => h.textContent?.includes('Checked'));
    expect(checked).toHaveAttribute('aria-sort', 'descending');
    expect(screen.queryByRole('button', { name: 'Signature' })).toBeNull();
  });

  it('keeps the empty copy when there are no attestations', () => {
    render(<VerificationAttestationTable rows={[]} signingKey={null} />);
    expect(screen.getByText(/No active Mind Light attestations/)).toBeInTheDocument();
  });
});
