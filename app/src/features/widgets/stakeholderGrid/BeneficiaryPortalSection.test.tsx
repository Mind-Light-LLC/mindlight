import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BeneficiaryPortalSection } from './BeneficiaryPortalSection';

describe('BeneficiaryPortalSection', () => {
  it('supports switching recipient types, accepting scholarships, and inspecting who gets the benefit', () => {
    const onNotify = vi.fn();
    render(
      <BeneficiaryPortalSection scopeId="ben-portal-test" isPreview={true} onNotify={onNotify} />,
    );

    expect(screen.getByTestId('allotment-card-health')).toBeInTheDocument();
    expect(screen.getByTestId('allotment-card-billing')).toBeInTheDocument();
    expect(screen.getByTestId('allotment-card-utility')).toBeInTheDocument();
    expect(screen.getByTestId('allotment-card-tax')).toBeInTheDocument();
    expect(screen.getByTestId('allotment-card-housing')).toBeInTheDocument();
    expect(screen.getByTestId('allotment-card-scholarship')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('accept-award-awd-scholar-1'));
    expect(onNotify).toHaveBeenCalledWith(
      'East Bay STEM & Community Scholarship: marked Accepted.',
    );

    fireEvent.change(screen.getByTestId('portal-recipient-kind'), {
      target: { value: 'school_institution' },
    });
    expect(screen.getByTestId('allotment-card-scholarship')).toHaveTextContent('$5,700 active');

    fireEvent.click(screen.getByTestId('beneficiary-ledger-tab'));
    expect(screen.getByTestId('operator-benefit-ledger')).toBeInTheDocument();
    expect(screen.getByTestId('ledger-row-awd-school-1')).toHaveTextContent(
      'Franklin Elementary Reading Lab',
    );

    fireEvent.click(screen.getByTestId('verify-award-awd-scholar-1'));
    expect(onNotify).toHaveBeenCalledWith(
      'East Bay STEM & Community Scholarship: marked Docs Verified.',
    );

    fireEvent.click(screen.getByTestId('disburse-award-awd-scholar-1'));
    expect(onNotify).toHaveBeenCalledWith(
      'East Bay STEM & Community Scholarship: marked Disbursed.',
    );
  });

  it('renders honest needs_info state when not in preview and no area inputs are provided', () => {
    render(<BeneficiaryPortalSection scopeId="ben-empty-test" isPreview={false} />);
    expect(screen.getByTestId('allotment-card-utility')).toHaveTextContent('Needs Info');
    expect(screen.getByTestId('allotment-card-utility')).toHaveTextContent('Enter ZIP and income');
  });
});
