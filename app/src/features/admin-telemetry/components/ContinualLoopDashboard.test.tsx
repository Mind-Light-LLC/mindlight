import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import type { ContinualLoopMetrics } from '@api';

vi.mock('@api', () => ({
  continualLoopMetricsApi: {
    fetch: vi.fn(),
  },
}));

import { continualLoopMetricsApi } from '@api';
import ContinualLoopDashboard from './ContinualLoopDashboard';

const fetchMock = continualLoopMetricsApi.fetch as unknown as ReturnType<typeof vi.fn>;

/** L0-heavy corpus: weak signal must look weak (warning surfaced). */
const l0HeavyMetrics: ContinualLoopMetrics = {
  outcomeCaptureRate: { withFeedback: 6, total: 10, rate: 0.6 },
  weightedSampleProxy: {
    totalWeight: 1.25,
    series: [
      { bucket: '2026-05-29', value: 0.5 },
      { bucket: '2026-05-30', value: 1.25 },
    ],
  },
  predictionDrift: {
    meanMagnitude: 3.4,
    series: [
      { bucket: '2026-05-29', value: 4.0 },
      { bucket: '2026-05-30', value: 2.8 },
    ],
  },
  evalScoreTrend: {
    meanOverall: 0.72,
    passRate: 0.5,
    series: [
      { bucket: '2026-05-29', value: 0.7 },
      { bucket: '2026-05-30', value: 0.74 },
    ],
  },
  preferenceGrowth: {
    total: 14,
    series: [
      { bucket: '2026-05-29', value: 8 },
      { bucket: '2026-05-30', value: 14 },
    ],
  },
  verificationLevels: {
    counts: { L0: 7, L1: 1, L2: 1, L3: 1, L4: 0 },
    total: 10,
    lowQualityShare: 0.8,
  },
};

/** Balanced/high corpus: no weak-signal warning. */
const balancedMetrics: ContinualLoopMetrics = {
  ...l0HeavyMetrics,
  verificationLevels: {
    counts: { L0: 1, L1: 1, L2: 3, L3: 3, L4: 2 },
    total: 10,
    lowQualityShare: 0.2,
  },
};

describe('ContinualLoopDashboard', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('renders all six panels with real metric content in the ready state', async () => {
    fetchMock.mockResolvedValueOnce(l0HeavyMetrics);

    render(<ContinualLoopDashboard />);

    await waitFor(() => {
      expect(screen.getByTestId('cl-ready')).toBeTruthy();
    });

    // All six panels present.
    expect(screen.getByTestId('cl-panel-capture')).toBeTruthy();
    expect(screen.getByTestId('cl-panel-sample')).toBeTruthy();
    expect(screen.getByTestId('cl-panel-drift')).toBeTruthy();
    expect(screen.getByTestId('cl-panel-eval')).toBeTruthy();
    expect(screen.getByTestId('cl-panel-preferences')).toBeTruthy();
    expect(screen.getByTestId('cl-panel-verification')).toBeTruthy();

    // Real numbers, not just structure.
    expect(screen.getByText('60.0%')).toBeTruthy(); // capture rate
    expect(screen.getByText('6 graded of 10 outcomes')).toBeTruthy();
    expect(screen.getByText('1.25')).toBeTruthy(); // weighted-sample proxy total
    expect(screen.getByText('3.40')).toBeTruthy(); // mean drift magnitude
    expect(screen.getByText('72.0%')).toBeTruthy(); // mean eval overall
    expect(screen.getByText(/Pass rate 50\.0%/)).toBeTruthy();
    expect(screen.getByText('14')).toBeTruthy(); // preference corpus total

    // The sample panel is honestly labeled a proxy.
    expect(screen.getByText(/effectiveSampleSize proxy/i)).toBeTruthy();
  });

  it('shows the L0..L4 distribution and the weak-signal warning for an L0-heavy corpus', async () => {
    fetchMock.mockResolvedValueOnce(l0HeavyMetrics);

    render(<ContinualLoopDashboard />);

    await waitFor(() => {
      expect(screen.getByTestId('cl-panel-verification')).toBeTruthy();
    });

    // Each ladder level rendered with its exact count + share.
    expect(screen.getByTestId('cl-verification-L0')).toHaveTextContent('7 (70.0%)');
    expect(screen.getByTestId('cl-verification-L1')).toHaveTextContent('1 (10.0%)');
    expect(screen.getByTestId('cl-verification-L2')).toHaveTextContent('1 (10.0%)');
    expect(screen.getByTestId('cl-verification-L3')).toHaveTextContent('1 (10.0%)');
    expect(screen.getByTestId('cl-verification-L4')).toHaveTextContent('0 (0.0%)');

    // HONEST framing: weak (L0 + L1) signal dominates -> explicit warning.
    const quality = screen.getByTestId('cl-verification-quality');
    expect(quality).toHaveTextContent(/Weak signal/i);
    expect(quality).toHaveTextContent('80.0%');
    expect(quality.className).toContain('warnBox');
  });

  it('does not show the weak-signal warning for a higher-verification corpus', async () => {
    fetchMock.mockResolvedValueOnce(balancedMetrics);

    render(<ContinualLoopDashboard />);

    await waitFor(() => {
      expect(screen.getByTestId('cl-verification-quality')).toBeTruthy();
    });

    const quality = screen.getByTestId('cl-verification-quality');
    expect(quality.textContent).not.toMatch(/Weak signal/i);
    expect(quality).toHaveTextContent(/Low-quality \(L0 \+ L1\) share: 20\.0%/);
    expect(quality).toHaveTextContent(/near-zero learning weight/i);
  });

  it('renders the zero state when there is no loop activity', async () => {
    fetchMock.mockResolvedValueOnce(null);

    render(<ContinualLoopDashboard />);

    await waitFor(() => {
      expect(screen.getByTestId('cl-empty')).toBeTruthy();
    });

    expect(screen.getByText(/No loop activity recorded yet/i)).toBeTruthy();
    // No panels in the zero state.
    expect(screen.queryByTestId('cl-panel-verification')).toBeNull();
  });

  it('renders the error state with a retry button on fetch failure', async () => {
    fetchMock.mockRejectedValueOnce(new Error('rls denied on phil_action_outcomes'));

    render(<ContinualLoopDashboard />);

    await waitFor(() => {
      expect(screen.getByTestId('cl-error')).toBeTruthy();
    });

    expect(screen.getByText(/rls denied on phil_action_outcomes/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /retry/i })).toBeTruthy();
  });
});
