import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  formatNumber,
  formatPercent,
  MiniBars,
  Stat,
  VerificationDistribution,
} from './continualLoopWidgets';

describe('continualLoopWidgets', () => {
  it('formats percentages and numbers consistently', () => {
    expect(formatPercent(0.625)).toBe('62.5%');
    expect(formatNumber(2000)).toBe('2000');
    expect(formatNumber(1.25)).toBe('1.25');
  });

  it('renders no truncation copy when metrics are within the fetch window', () => {
    render(
      <div>
        <Stat label="Preference corpus" value="14" sub="Cumulative preference pairs." />
        <MiniBars
          label="Preference corpus"
          points={[
            { bucket: '2026-05-29', value: 8 },
            { bucket: '2026-05-30', value: 14 },
          ]}
        />
        <VerificationDistribution
          counts={{ L0: 2, L1: 0, L2: 4, L3: 2, L4: 2 }}
          total={10}
          lowQualityShare={0.2}
        />
      </div>,
    );

    expect(screen.queryByTestId('cl-stat-truncated')).toBeNull();
    expect(screen.queryByTestId('cl-series-truncated')).toBeNull();
    expect(screen.queryByTestId('cl-verification-truncated')).toBeNull();
  });

  it('renders explicit window-truncation copy on Stat when truncated is true', () => {
    render(
      <Stat
        label="Weighted-sample proxy"
        value="412.50"
        truncated
        windowLimit={2000}
        totalRows={3400}
      />,
    );

    const notice = screen.getByTestId('cl-stat-truncated');
    expect(notice).toHaveTextContent(
      'Windowed to newest 2,000 of 3,400 rows; older history is excluded from windowed sums and trends.',
    );
  });

  it('renders truncation copy on MiniBars when series points carry truncation metadata', () => {
    render(
      <MiniBars
        label="Preference corpus"
        points={[
          {
            bucket: '2026-05-29',
            value: 1000,
            truncated: true,
            windowLimit: 2000,
            totalRows: 3400,
          },
          {
            bucket: '2026-05-30',
            value: 2000,
            truncated: true,
            windowLimit: 2000,
            totalRows: 3400,
          },
        ]}
      />,
    );

    const notice = screen.getByTestId('cl-series-truncated');
    expect(notice).toHaveTextContent(
      'Windowed to newest 2,000 of 3,400 rows; older history is excluded from windowed sums and trends.',
    );
  });

  it('renders capped-window copy on MiniBars when exact count is unavailable', () => {
    render(
      <MiniBars
        label="Weighted sample"
        points={[
          {
            bucket: '2026-05-30',
            value: 25,
            truncated: true,
            windowLimit: 2000,
          },
        ]}
      />,
    );

    const notice = screen.getByTestId('cl-series-truncated');
    expect(notice).toHaveTextContent('Capped at newest 2,000 rows; not a complete all-time total.');
  });

  it('renders truncation notice and normalizes shares over sampled outcomes in VerificationDistribution', () => {
    render(
      <VerificationDistribution
        counts={{ L0: 500, L1: 500, L2: 500, L3: 500, L4: 0 }}
        total={5000}
        lowQualityShare={0.5}
      />,
    );

    expect(screen.getByTestId('cl-verification-L0')).toHaveTextContent('500 (25.0%)');
    const notice = screen.getByTestId('cl-verification-truncated');
    expect(notice).toHaveTextContent(
      'Windowed to newest 2,000 of 5,000 outcomes; older history is excluded from windowed sums and trends.',
    );
  });
});
