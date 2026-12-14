import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorldLensSection } from './WorldLensSection';
import { worldLensOption } from '../utils/worldLensCatalog';

const NONE = { count: 0, latestYear: null, readAt: null };

describe('WorldLensSection', () => {
  it('lists Off first, then the six lenses in the approved order', () => {
    render(
      <WorldLensSection
        code={null}
        option={null}
        status="off"
        summary={NONE}
        select={vi.fn()}
        retry={vi.fn()}
      />,
    );
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.textContent?.trim().split('\n')[0])).toEqual([
      'Off',
      expect.stringContaining('Living in poverty'),
      expect.stringContaining('Without a home'),
      expect.stringContaining('Children out of school'),
      expect.stringContaining('Girls finishing primary school'),
      expect.stringContaining('Adults who cannot read'),
      expect.stringContaining('Births per woman'),
    ]);
    expect(radios[0]).toHaveAttribute('aria-checked', 'true');
  });

  it('selects a lens and lets Off switch it back', () => {
    const select = vi.fn();
    render(
      <WorldLensSection
        code="poverty"
        option={worldLensOption('poverty')}
        status="ready"
        summary={{ count: 12, latestYear: 2022, readAt: null }}
        select={select}
        retry={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('radio', { name: /births per woman/i }));
    expect(select).toHaveBeenCalledWith('births_per_woman');
    fireEvent.click(screen.getByRole('radio', { name: 'Off' }));
    expect(select).toHaveBeenCalledWith(null);
  });

  it('offers a retry on a failed read and never prints a zero', () => {
    const retry = vi.fn();
    render(
      <WorldLensSection
        code="poverty"
        option={worldLensOption('poverty')}
        status="error"
        summary={NONE}
        select={vi.fn()}
        retry={retry}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/\b0\b/)).toBeNull();
    expect(screen.getByText(/could not read the rows/i)).toBeInTheDocument();
  });
});
