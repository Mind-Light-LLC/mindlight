import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ImportResult } from './ImportResult';

/**
 * The regression this pins: the success screen took a single `count`, which
 * DonorImporter filled with `metrics.successful` (accepted GIFT rows), and
 * rendered it as "N donor records". A 40-row export from 12 people therefore
 * announced 40 donors.
 *
 * That is the first number we ever show a fundraiser about their own data, and
 * it was wrong by the exact factor that makes a donor export worth importing:
 * repeated constituents. The two counts are now separate props and neither is
 * relabelled as the other.
 */
describe('ImportResult', () => {
  const text = (donors: number, gifts: number) => {
    const { container } = render(<ImportResult result={{ donors, gifts }} onClose={vi.fn()} />);
    return container.textContent?.replace(/\s+/g, ' ') ?? '';
  };

  it('reports gifts and donors as two different numbers', () => {
    expect(text(12, 40)).toContain('40 gifts from 12 donors');
  });

  it('never reports the gift count as a donor count', () => {
    const rendered = text(12, 40);
    expect(rendered).not.toContain('40 donors');
    expect(rendered).not.toContain('40 donor records');
  });

  it('singularizes each count independently', () => {
    expect(text(1, 1)).toContain('1 gift from 1 donor');
    expect(text(1, 3)).toContain('3 gifts from 1 donor');
  });

  it('handles the one-gift-per-donor file without implying dedup happened', () => {
    expect(text(9, 9)).toContain('9 gifts from 9 donors');
  });

  it('closes on the action', () => {
    const onClose = vi.fn();
    render(<ImportResult result={{ donors: 2, gifts: 5 }} onClose={onClose} />);
    screen.getByRole('button', { name: /close/i }).click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
