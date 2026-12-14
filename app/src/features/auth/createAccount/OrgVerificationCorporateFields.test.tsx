import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OrgVerificationCorporateFields from './OrgVerificationCorporateFields';

describe('OrgVerificationCorporateFields', () => {
  it('forwards industry, annual matching pool, and company size selections', () => {
    const onIndustryChange = vi.fn();
    const onAnnualPoolChange = vi.fn();
    const onCompanySizeChange = vi.fn();

    render(
      <OrgVerificationCorporateFields
        industry="Biotech"
        onIndustryChange={onIndustryChange}
        annualPoolDollars="25000"
        onAnnualPoolChange={onAnnualPoolChange}
        companySize="51-250 employees"
        onCompanySizeChange={onCompanySizeChange}
        busy={false}
      />,
    );

    fireEvent.change(screen.getByLabelText('Industry / Sector'), {
      target: { value: 'Clean Energy' },
    });
    expect(onIndustryChange).toHaveBeenCalledWith('Clean Energy');

    fireEvent.change(screen.getByLabelText('Annual matching pool in USD (optional)'), {
      target: { value: '100000' },
    });
    expect(onAnnualPoolChange).toHaveBeenCalledWith('100000');

    const selectedBtn = screen.getByRole('button', { name: '51-250 employees' });
    expect(selectedBtn).toHaveAttribute('aria-pressed', 'true');

    const nextSizeBtn = screen.getByRole('button', { name: '1,000+ employees' });
    expect(nextSizeBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(nextSizeBtn);
    expect(onCompanySizeChange).toHaveBeenCalledWith('1,000+ employees');
  });

  it('disables text inputs while busy', () => {
    render(
      <OrgVerificationCorporateFields
        industry=""
        onIndustryChange={vi.fn()}
        annualPoolDollars=""
        onAnnualPoolChange={vi.fn()}
        companySize="1-50 employees"
        onCompanySizeChange={vi.fn()}
        busy
      />,
    );

    expect(screen.getByLabelText('Industry / Sector')).toBeDisabled();
    expect(screen.getByLabelText('Annual matching pool in USD (optional)')).toBeDisabled();
  });
});
