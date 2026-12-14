import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorldLensPlaceSheet } from './WorldLensPlaceSheet';
import type { WorldLensPlaceState } from '../hooks/useWorldLensPlace';

const PLACE = { id: 'NER', name: 'Niger', region: 'Western Africa' };
const READY: WorldLensPlaceState = {
  status: 'ready',
  place: PLACE,
  error: null,
  comparing: false,
  compare: null,
  followed: false,
  report: {
    place: PLACE,
    tiles: [
      {
        code: 'girls_finishing_primary',
        label: 'Girls finishing primary school',
        value: '33%',
        note: 'World Bank, 2022',
      },
      { code: 'homelessness', label: 'Without a home', value: null, note: 'No global source.' },
    ],
    orgs: [
      { id: 'a', name: 'Declared Org', category: 'Education', place: 'Niger', basis: 'declared' },
    ],
    declaredPlaceIds: ['NER'],
    gapSentence: 'No reading yet for without a home. 1 on Mind Light, 1 by areas they declared.',
    receipts: [],
    camera: null,
  },
};
const handlers = {
  onBack: vi.fn(),
  onRetry: vi.fn(),
  onToggleFollow: vi.fn(),
  onCompare: vi.fn(),
  onSelectResponder: vi.fn(),
};

describe('WorldLensPlaceSheet', () => {
  it('names the place, prints the value with its source, No data yet for the gap, the org with Give, and the gap sentence', () => {
    render(
      <WorldLensPlaceSheet state={READY} activeCode="girls_finishing_primary" {...handlers} />,
    );
    expect(screen.getByRole('heading', { name: /Niger/ })).toHaveTextContent(
      'Western Africa · population: No data yet',
    );
    expect(screen.getByText('33%')).toBeInTheDocument();
    expect(screen.getByText('No data yet')).toBeInTheDocument();
    expect(screen.getByText(/No global source\./)).toBeInTheDocument();
    expect(screen.getByText('Declared this area')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Give' }));
    expect(handlers.onSelectResponder).toHaveBeenCalledWith('a');
    expect(screen.getByText(/1 on Mind Light, 1 by areas they declared/)).toBeInTheDocument();
    expect(screen.getByText('Public records not read yet')).toBeInTheDocument();
    expect(screen.queryByText(/\b0 /)).toBeNull();
  });

  it('goes back to the filters, follows, and compares', () => {
    render(<WorldLensPlaceSheet state={READY} activeCode={null} {...handlers} />);
    fireEvent.click(screen.getByRole('button', { name: 'Back to filters' }));
    expect(handlers.onBack).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Follow Niger' }));
    expect(handlers.onToggleFollow).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    expect(handlers.onCompare).toHaveBeenCalled();
  });

  it('shows the comparison beside each tile and the error with a retry', () => {
    const { rerender } = render(
      <WorldLensPlaceSheet
        state={{
          ...READY,
          compare: {
            place: { id: 'MLI', name: 'Mali', region: null },
            tiles: [{ code: 'girls_finishing_primary', label: 'x', value: '45%', note: '' }],
          },
        }}
        activeCode={null}
        {...handlers}
      />,
    );
    expect(screen.getByText(/· Mali 45%/)).toBeInTheDocument();
    rerender(
      <WorldLensPlaceSheet
        state={{ ...READY, status: 'error', report: null, error: 'The World Lens refused.' }}
        activeCode={null}
        {...handlers}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('The World Lens refused.');
  });
});
