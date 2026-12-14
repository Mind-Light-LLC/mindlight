import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SECURITY_CLAIMS } from '../securityClaims';
import AssuranceStatements from './AssuranceStatements';

vi.mock('@contexts/DeviceContext', () => ({
  useDevice: () => ({ isMobile: false }),
}));

describe('AssuranceStatements', () => {
  it('renders every verified fact an ED can read without a call', () => {
    render(<AssuranceStatements />);

    expect(screen.getByRole('heading', { level: 2, name: /what we can state/i })).toBeTruthy();
    for (const claim of SECURITY_CLAIMS) {
      expect(screen.getByRole('heading', { level: 3, name: claim.title })).toBeTruthy();
      expect(screen.getByText(claim.body)).toBeTruthy();
    }
    expect(screen.getByText(/inference may send context/i)).toBeTruthy();
    expect(screen.getByText(/58 such functions/i)).toBeTruthy();
    expect(screen.getByText(/does not hold SOC 2/i)).toBeTruthy();
    expect(screen.getByText(/independent penetration test/i)).toBeTruthy();
  });
});
