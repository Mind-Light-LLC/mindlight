import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { V8Donut, V8Funnel, V8Gantt } from './v8ExtraCharts';
import type { GanttLaneDatum } from './viewEvaluator';

describe('v8ExtraCharts', () => {
  it('renders Gantt, Donut, and Funnel SVG marks cleanly', () => {
    // prettier-ignore
    const lane: GanttLaneDatum = { id: 'l-1', label: 'Grant A', sublabel: 'Funder', startPct: 10, widthPct: 40, tone: 's1', amountLabel: '$50k' };
    const { container } = render(
      <>
        <V8Gantt lanes={[lane]} axis={['Jul', 'Aug', 'Sep']} todayPct={35} />
        <V8Donut rings={[{ label: 'Awarded', pct: 75, valueLabel: '$75k' }]} pace={0.75} />
        <V8Funnel stages={[{ label: 'Submitted', count: 4, amountLabel: '$75k', pct: 100 }]} />
      </>,
    );
    expect(container.querySelectorAll('svg').length).toBeGreaterThanOrEqual(1);
    expect(container.querySelector('[class*="ganttToday"]')).toBeTruthy();
    expect(container.querySelectorAll('line')).toHaveLength(1);
  });

  it('supports optional todayPct and lane warn on V8Gantt and optional pace, ofLabel, paceRow on V8Donut', () => {
    const lane: GanttLaneDatum = {
      id: 'shift-1',
      label: 'Morning intake',
      sublabel: '8 AM to 12 PM, needs 2',
      startPct: 0,
      widthPct: 50,
      tone: 's1',
      amountLabel: '3 of 5',
      warn: true,
    };
    const { container } = render(
      <>
        <V8Gantt lanes={[lane]} axis={['8 AM', '12 PM', '4 PM']} />
        <V8Donut
          rings={[{ label: 'Sponsors', pct: 71, valueLabel: '$64,000', ofLabel: 'of $90,000' }]}
          paceRow={{ label: 'Time to gala used', value: '47%', note: '137 days left' }}
        />
      </>,
    );
    expect(container.querySelector('[class*="ganttToday"]')).toBeNull();
    expect(screen.getByText('8 AM to 12 PM, needs 2').className).toContain('ganttSubWarn');
    expect(container.querySelectorAll('line')).toHaveLength(0);
    expect(screen.getByText('of $90,000')).toBeInTheDocument();
    expect(screen.getByText('Time to gala used')).toBeInTheDocument();
    expect(screen.getByText('47%')).toBeInTheDocument();
    expect(screen.getByText('137 days left')).toBeInTheDocument();
  });
});
