import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  V8Area,
  V8Bars,
  V8Battery,
  V8Legend,
  V8Sankey,
  V8Timeline,
  V8WeekBars,
  V8YearRings,
} from './v8Charts';

describe('v8Charts', () => {
  it('renders V8Area, V8Bars, and V8Legend', () => {
    const barData = {
      cols: [
        [24, 10, 4, 2],
        [30, 12, 6, 0],
      ],
      slots: 4,
      ax: ['Jan', 'Apr', 'Jul', 'Oct'],
      channels: ['Grants', 'People', 'Events', 'Earned'],
    };
    render(
      <div>
        <V8Area v={[42, 48, 51, 56]} ax={['Aug', 'Nov']} gd />
        <V8Bars d={barData} ax />
        <V8Legend d={barData} />
      </div>,
    );
    expect(screen.getByText('Aug')).toBeInTheDocument();
    expect(screen.getByText('Grants')).toBeInTheDocument();
    expect(screen.getByText('$54K')).toBeInTheDocument();
  });

  it('renders V8Sankey, V8Timeline, V8YearRings, V8Battery, and V8WeekBars', () => {
    render(
      <div>
        <V8Sankey
          f={{
            src: [['Grants', 80]],
            mid: [['Operating', 80]],
            dst: [['Programs', 80]],
            a: [[0, 0, 80]],
            b: [[0, 0, 80]],
          }}
        />
        <V8Timeline items={[['Alder Creek', 'g1', 'app', 18]]} />
        <V8YearRings rings={[['Revenue', 68, 'var(--wg-s0)']]} pace={0.75} />
        <V8Battery months={5.4} />
        <V8WeekBars
          days={[
            ['M', 0.4, false],
            ['T', 0.8, true],
          ]}
        />
      </div>,
    );
    expect(screen.getByText('Operating')).toBeInTheDocument();
    expect(screen.getByText('Alder Creek')).toBeInTheDocument();
    expect(screen.getByText('5 weeks')).toBeInTheDocument();
    expect(screen.getByText('T')).toBeInTheDocument();
  });

  it('supports V8Bars prior pairs, totals, sub captions, and custom V8Legend items', () => {
    const data = {
      cols: [[120], [150]],
      prior: [100, 140],
      totals: true,
      slots: 2,
      ax: ['Mon', 'Tue'],
      sub: ['$120K', '$150K'],
    };
    render(
      <div>
        <V8Bars d={data} ax />
        <V8Legend
          d={data}
          items={[
            { label: 'This week', value: '533', swatch: 'k0' },
            { label: 'Week before', value: '489', swatch: 'ghost' },
            { label: 'Still ahead', swatch: 'future' },
          ]}
        />
      </div>,
    );
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('$120K')).toBeInTheDocument();
    expect(screen.getByText('This week')).toBeInTheDocument();
    expect(screen.getByText('533')).toBeInTheDocument();
    expect(screen.getByText('Still ahead')).toBeInTheDocument();
  });

  it('supports optional pace on V8YearRings and exact/label on V8Battery', () => {
    const { container } = render(
      <div>
        <V8YearRings rings={[['Growth', 70, 'var(--wg-s1)']]} />
        <V8Battery months={7.6} />
        <V8Battery months={7.6} exact label="38 of 60 households housed" />
      </div>,
    );
    expect(container.querySelectorAll('line')).toHaveLength(0);
    const img = screen.getByRole('img', { name: '38 of 60 households housed' });
    const exactCell = img.querySelectorAll('b')[7] as HTMLElement;
    expect(exactCell.style.getPropertyValue('--f')).toBe('0.60');

    const defaultBat = container.querySelectorAll('[class*="bat"]')[0];
    const defaultCell = defaultBat?.querySelectorAll('b')[7] as HTMLElement;
    expect(defaultCell.style.getPropertyValue('--f')).toBe('0.73');
  });
});
