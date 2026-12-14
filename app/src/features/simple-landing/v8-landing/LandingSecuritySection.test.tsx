import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LandingSecuritySection } from './LandingSecuritySection';

describe('LandingSecuritySection', () => {
  it('renders the 4 hoverable core benefit tabs and switches the Blender animation stage', () => {
    const { container } = render(<LandingSecuritySection />);
    const section = container.querySelector('#sec-security');
    expect(section).not.toBeNull();
    expect(section).toHaveAttribute('tabindex', '-1');

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /Clarity for your board\. Control for your team\./i,
      }),
    ).toBeInTheDocument();

    for (const label of ['Governance', 'Security', 'Auditability', 'Benefits']) {
      expect(screen.getByRole('tab', { name: new RegExp(label, 'i') })).toBeInTheDocument();
    }

    expect(screen.getByTestId('core-benefit-tab-governance')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByTestId('core-benefit-animation-stage')).toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByTestId('core-benefit-tab-auditability'));
    expect(screen.getByTestId('core-benefit-tab-auditability')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText(/12\+ hrs\/mo/i)).toBeInTheDocument();
  });
});
