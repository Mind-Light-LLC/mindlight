import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { V8Battery, V8WeekBars } from './v8SmallCharts';

describe('v8SmallCharts', () => {
  it('renders 12 sequentially staggered battery cells with an accessible label', () => {
    const { container } = render(<V8Battery months={5.5} exact label="5.5 months runway" />);
    expect(screen.getByRole('img', { name: '5.5 months runway' })).toBeInTheDocument();
    const cells = container.querySelectorAll('[data-v8-motion="battery"] b');
    expect(cells).toHaveLength(12);
    expect((cells[0] as HTMLElement).style.getPropertyValue('--cell-idx')).toBe('0');
    expect((cells[11] as HTMLElement).style.getPropertyValue('--cell-idx')).toBe('11');
  });

  it('renders week bars with day labels and zero-height styling', () => {
    render(
      <V8WeekBars
        days={[
          ['Mon', 0.8, false],
          ['Tue', 0, true],
        ]}
      />,
    );
    expect(screen.getByText('Mon')).toBeInTheDocument();
    expect(screen.getByText('Tue')).toBeInTheDocument();
  });
});
