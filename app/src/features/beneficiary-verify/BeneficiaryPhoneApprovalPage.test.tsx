import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BeneficiaryPhoneApprovalPage } from './BeneficiaryPhoneApprovalPage';

vi.mock('@api', async () => {
  const actual = await vi.importActual<
    typeof import('../../api/domains/clearinghouse/eligibilityVerifyApi')
  >('../../api/domains/clearinghouse/eligibilityVerifyApi');
  return actual;
});

describe('BeneficiaryPhoneApprovalPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('walks a beneficiary from consent to source verification and mints a zero-PII verified card', () => {
    render(
      <MemoryRouter initialEntries={['/verify/eligibility/mlv_demo_phone_123']}>
        <Routes>
          <Route path="/verify/eligibility/:token" element={<BeneficiaryPhoneApprovalPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('beneficiary-phone-approval-page')).toBeTruthy();
    expect(screen.getByText(/Verify once for/i)).toBeTruthy();

    fireEvent.click(screen.getByTestId('approval-continue-btn'));
    expect(screen.getByText(/Choose how to verify/i)).toBeTruthy();

    fireEvent.click(screen.getByTestId('source-option-plaid_income'));
    fireEvent.click(screen.getByTestId('approval-mint-btn'));

    expect(screen.getByTestId('verified-wallet-card')).toBeTruthy();
    expect(screen.getByText('<= 138% FPL')).toBeTruthy();
    expect(screen.getByText('CA 94538')).toBeTruthy();
    expect(screen.getByTestId('verified-share-confirmation')).toBeTruthy();
  });

  it('shows a graceful expired state for unknown tokens', () => {
    render(
      <MemoryRouter initialEntries={['/verify/eligibility/invalid-token']}>
        <Routes>
          <Route path="/verify/eligibility/:token" element={<BeneficiaryPhoneApprovalPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('beneficiary-approval-invalid')).toBeTruthy();
  });
});
