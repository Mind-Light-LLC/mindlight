import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/fixtures';
import { LiquidGraph } from './LiquidGraph';

// Mock framer-motion to avoid complicated animation test logic
vi.mock('framer-motion', async () => {
  const actual = await vi.importActual('framer-motion');
  return {
    ...actual,
    motion: {
      path: 'path',
      div: 'div',
    },
    AnimatePresence: ({ children }) => <>{children}</>,
  };
});

describe('LiquidGraph', () => {
  it('renders the given title and total items', () => {
    const data = [10, 20, 30, 40, 50];
    // Total = 150
    renderWithProviders(<LiquidGraph data={data} title="TEST GRAPH" unit="test unit" />);

    expect(screen.getByText('TEST GRAPH')).toBeInTheDocument();
    expect(screen.getByText('150')).toBeInTheDocument();
    expect(screen.getByText('TOTAL TEST UNIT')).toBeInTheDocument();
  });

  it('calculates average and trend correctly for positive trend', () => {
    const data = [10, 10, 10, 10, 60];
    // max = 60, total = 100, avg = 20, trend = up
    renderWithProviders(<LiquidGraph data={data} animated={false} />);

    expect(screen.getByText('PEAK')).toBeInTheDocument();
    expect(screen.getByText('60')).toBeInTheDocument(); // Peak

    expect(screen.getByText('AVERAGE')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument(); // Average

    expect(screen.getByText('TREND')).toBeInTheDocument();
    expect(screen.getByText('POSITIVE')).toBeInTheDocument(); // Trend up
  });

  it('calculates trend correctly for negative trend', () => {
    const data = [100, 50, 20, 10];
    renderWithProviders(<LiquidGraph data={data} animated={false} />);

    expect(screen.getByText('NEGATIVE')).toBeInTheDocument(); // trend down
  });

  it('renders custom labels', () => {
    const labels = ['Q1', 'Q2', 'Q3', 'Q4'];
    const data = [10, 20, 20, 10];
    renderWithProviders(<LiquidGraph data={data} labels={labels} animated={false} />);

    labels.forEach((label) => {
      expect(screen.getByText(label)).toBeInTheDocument();
    });
  });

  it('tints the title with the provided accent (default stays gold for other callers)', () => {
    const data = [10, 20, 30];
    const { rerender } = renderWithProviders(
      <LiquidGraph data={data} title="DEFAULT GOLD" animated={false} />,
    );
    // Default accent keeps the brand gold so existing callers are unchanged.
    expect((screen.getByText('DEFAULT GOLD') as HTMLElement).style.color).toBe('rgb(212, 175, 55)');

    rerender(<LiquidGraph data={data} title="GREEN ACCENT" animated={false} accent="#22c55e" />);
    expect((screen.getByText('GREEN ACCENT') as HTMLElement).style.color).toBe('rgb(34, 197, 94)');
  });
});
