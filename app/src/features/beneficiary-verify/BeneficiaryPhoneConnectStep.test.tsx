import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BeneficiaryPhoneConnectStep } from './BeneficiaryPhoneConnectStep';

describe('BeneficiaryPhoneConnectStep', () => {
  it('renders source choices, household attestation checkbox, and disables minting when unattested', () => {
    const onComplete = vi.fn();
    const onSelectSource = vi.fn();
    render(
      <BeneficiaryPhoneConnectStep
        session={{
          id: 'evs_1',
          approvalToken: 'mlv_1',
          approvalUrl: 'https://mindlight.studio/verify/eligibility/mlv_1',
          programLabel: 'Pantry Relief',
          organizationName: 'Bright Harbor',
          triggerMode: 'beneficiary_phil',
          deliveryChannel: 'sms',
          phoneLast4: '4821',
          requestedClaims: ['income_fpl_band'],
          status: 'pending_phone',
          expiresAtIso: '2026-12-13T00:00:00Z',
          createdAtIso: '2026-12-11T00:00:00Z',
          smsDispatched: true,
        }}
        sourceProvider="plaid_income"
        annualIncomeUsd={34_000}
        householdSize={3}
        householdAttested={false}
        stateCode="CA"
        zipCode="94538"
        shareImmediately={true}
        onSelectSource={onSelectSource}
        onChangeIncome={vi.fn()}
        onChangeHouseholdSize={vi.fn()}
        onChangeHouseholdAttested={vi.fn()}
        onChangeStateCode={vi.fn()}
        onChangeZipCode={vi.fn()}
        onChangeShareImmediately={vi.fn()}
        onComplete={onComplete}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('source-option-argyle_payroll'));
    expect(onSelectSource).toHaveBeenCalledWith('argyle_payroll');
    expect((screen.getByTestId('approval-mint-btn') as HTMLButtonElement).disabled).toBe(true);
  });
});
