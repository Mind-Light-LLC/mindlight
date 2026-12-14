import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorldLensLegend } from './WorldLensLegend';
import { worldLensOption } from '../utils/worldLensCatalog';

describe('WorldLensLegend', () => {
  it('names the lens, the ramp ends, the hatch count, the source row and the read time', () => {
    render(
      <WorldLensLegend
        option={worldLensOption('girls_finishing_primary')}
        status="ready"
        summary={{ count: 180, latestYear: 2022, readAt: '2026-10-12T20:05:00.000Z' }}
        noDataCount={37}
        onClose={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('heading', { name: 'Girls finishing primary school' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Under 40%')).toBeInTheDocument();
    expect(screen.getByText('Nearly all')).toBeInTheDocument();
    expect(screen.getByText('No data for 37 countries')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'World Bank' })).toHaveAttribute(
      'href',
      'https://data.worldbank.org/indicator/SE.PRM.CMPT.FE.ZS',
    );
    expect(screen.getByText('SE.PRM.CMPT.FE.ZS')).toBeInTheDocument();
    expect(screen.getByText(/, 2022\. Read 12 Oct 2026, 20:05 UTC\./)).toBeInTheDocument();
  });

  it('reads No data yet rather than a year when nothing was read, and closes to Off', () => {
    const onClose = vi.fn();
    render(
      <WorldLensLegend
        option={worldLensOption('poverty')}
        status="ready"
        summary={{ count: 0, latestYear: null, readAt: null }}
        noDataCount={null}
        onClose={onClose}
      />,
    );
    expect(screen.getByText(/No data yet/)).toBeInTheDocument();
    expect(screen.getByText('No data: hatched')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn the lens off' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows the definition instead of a ramp for a lens with no publisher', () => {
    render(
      <WorldLensLegend
        option={worldLensOption('homelessness')}
        status="no_source"
        summary={{ count: 0, latestYear: null, readAt: null }}
        noDataCount={null}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByText('Under 40%')).toBeNull();
    expect(screen.getByText(/no global source publishes a comparable count/i)).toBeInTheDocument();
  });
});
