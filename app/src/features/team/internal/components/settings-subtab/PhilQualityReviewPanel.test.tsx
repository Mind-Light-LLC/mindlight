import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchQualityMock = vi.hoisted(() => vi.fn());
const saveQualityMock = vi.hoisted(() => vi.fn());
const fetchConfidentialMock = vi.hoisted(() => vi.fn());
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('@api', () => ({
  DEFAULT_PHIL_QUALITY_REVIEW_ENABLED: true,
  fetchPhilQualityReview: (...args: unknown[]) => fetchQualityMock(...args),
  savePhilQualityReview: (...args: unknown[]) => saveQualityMock(...args),
  fetchNonprofitConfidentialMode: (...args: unknown[]) => fetchConfidentialMock(...args),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMock,
}));

import { PhilQualityReviewPanel } from './PhilQualityReviewPanel';

describe('PhilQualityReviewPanel', () => {
  beforeEach(() => {
    fetchQualityMock.mockReset();
    saveQualityMock.mockReset();
    fetchConfidentialMock.mockReset();
    toastMock.success.mockReset();
    toastMock.error.mockReset();
    fetchQualityMock.mockResolvedValue(true);
    fetchConfidentialMock.mockResolvedValue(false);
    saveQualityMock.mockResolvedValue(false);
  });

  afterEach(() => {
    cleanup();
  });

  it('loads the workspace setting and lets leadership turn quality review off', async () => {
    render(<PhilQualityReviewPanel nonprofitId="np-1" canEdit />);

    const toggle = screen.getByRole('switch', { name: 'Phil quality review' });
    await waitFor(() => expect(toggle).not.toBeDisabled());
    expect(toggle).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(toggle);
    await waitFor(() => expect(saveQualityMock).toHaveBeenCalledWith('np-1', false));
    expect(toastMock.success).toHaveBeenCalledWith('Quality review turned off for this workspace.');
  });

  it('forces the toggle to false and disabled when workspace Confidential / HIPAA Mode is active', async () => {
    fetchQualityMock.mockResolvedValue(true);
    fetchConfidentialMock.mockResolvedValue(true);

    render(<PhilQualityReviewPanel nonprofitId="np-1" canEdit />);

    expect(
      await screen.findByText(
        /Phil quality review is forced off by database policy while Confidential \/ HIPAA Mode is enabled/i,
      ),
    ).toBeInTheDocument();

    const toggle = screen.getByRole('switch', { name: 'Phil quality review' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(toggle).toBeDisabled();

    fireEvent.click(toggle);
    expect(saveQualityMock).not.toHaveBeenCalled();
  });

  it('disables the switch when the viewer is not organization leadership', async () => {
    render(<PhilQualityReviewPanel nonprofitId="np-1" canEdit={false} />);

    await waitFor(() => expect(fetchQualityMock).toHaveBeenCalledWith('np-1'));
    const toggle = screen.getByRole('switch', { name: 'Phil quality review' });
    expect(toggle).toBeDisabled();
    expect(screen.getByText(/Only leadership can change this/i)).toBeInTheDocument();
  });
});
