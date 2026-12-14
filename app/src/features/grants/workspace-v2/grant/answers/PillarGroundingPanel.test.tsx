import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PillarGroundingPanel from './PillarGroundingPanel';
import { buildGroundingPillars } from './groundingModel';

/**
 * The panel renders the three pillars with their facts, honest empty states for
 * pillars with no data, loading/error states, and fires onInsertFact when a fact
 * is inserted (the primary interaction).
 */

const populatedPillars = buildGroundingPillars({
  mission: { mission_statement: 'We end hunger', problem_statement: 'Food insecurity is high' },
  pillars: [{ name: 'Meals', description: 'Daily meals for families' }],
  roster: [{ full_name: 'Ada Lovelace', role: 'Director' }],
  programs: [{ name: 'Pantry', description: 'Weekly grocery distribution' }],
});

describe('PillarGroundingPanel', () => {
  it('renders all three pillars', () => {
    render(<PillarGroundingPanel pillars={populatedPillars} />);
    expect(screen.getByRole('heading', { name: 'Mission and Strategy' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'People and Capacity' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Financials and Track Record' }),
    ).toBeInTheDocument();
    expect(screen.getByText('We end hunger')).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace, Director')).toBeInTheDocument();
  });

  it('shows honest empty states for pillars with no data', () => {
    const emptyPillars = buildGroundingPillars({
      mission: null,
      pillars: [],
      roster: [],
      programs: [],
    });
    render(<PillarGroundingPanel pillars={emptyPillars} />);
    expect(screen.getByText(/No mission or strategy details yet/i)).toBeInTheDocument();
    expect(screen.getByText(/No teammates on the roster yet/i)).toBeInTheDocument();
    expect(screen.getByText(/No programs yet/i)).toBeInTheDocument();
  });

  it('shows the loading state', () => {
    render(<PillarGroundingPanel pillars={[]} loading />);
    expect(screen.getByText(/Loading your records/i)).toBeInTheDocument();
  });

  it('shows the error state', () => {
    render(<PillarGroundingPanel pillars={[]} error="boom" />);
    expect(screen.getByText(/Could not load your records: boom/i)).toBeInTheDocument();
  });

  it('fires onInsertFact when a fact is inserted (primary interaction)', () => {
    const onInsertFact = vi.fn();
    render(<PillarGroundingPanel pillars={populatedPillars} onInsertFact={onInsertFact} />);
    fireEvent.click(screen.getAllByRole('button', { name: /Insert .* fact/i })[0]);
    expect(onInsertFact).toHaveBeenCalledTimes(1);
    expect(onInsertFact.mock.calls[0][0]).toHaveProperty('text');
  });

  it('renders read-only (no Insert buttons) when no handler is given', () => {
    render(<PillarGroundingPanel pillars={populatedPillars} />);
    expect(screen.queryByRole('button', { name: /Insert .* fact/i })).not.toBeInTheDocument();
  });
});
