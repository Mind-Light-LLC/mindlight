import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PhilVerifyOnceCard } from './PhilVerifyOnceCard';

vi.mock('@api', async () => {
  const actual = await vi.importActual<
    typeof import('../../api/domains/clearinghouse/eligibilityVerifyApi')
  >('../../api/domains/clearinghouse/eligibilityVerifyApi');
  return actual;
});

vi.mock('@api/client', () => ({
  default: {
    invoke: vi.fn(async () => ({ data: null, error: new Error('sandbox fallback') })),
  },
}));

describe('PhilVerifyOnceCard', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('sends an immediate Mind Light phone approval link when Verify is clicked', async () => {
    const onNotify = vi.fn();
    render(
      <PhilVerifyOnceCard
        scopeId="ben-scope-1"
        organizationName="Bright Harbor Community"
        onNotify={onNotify}
      />,
    );

    fireEvent.change(screen.getByTestId('phil-verify-phone-input'), {
      target: { value: '4155554821' },
    });
    fireEvent.click(screen.getByTestId('phil-verify-send-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('phil-verify-link-banner')).toBeTruthy();
    });
    expect(screen.getByTestId('phil-verify-open-link').getAttribute('href')).toMatch(
      /^\/verify\/eligibility\/mlv_/,
    );
    expect(onNotify).toHaveBeenCalledWith('Approval link sent to phone ending in 4821.');
  });
});
