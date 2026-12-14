import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DonorDirectory from './DonorDirectory';

describe('DonorDirectory preview', () => {
  it('counts matching examples and preserves record selection and empty search', () => {
    render(<DonorDirectory />);
    expect(screen.getByText('6 example donors')).toBeInTheDocument();
    const search = screen.getByRole('searchbox', { name: 'Search donors' });
    fireEvent.change(search, { target: { value: 'gala' } });
    expect(screen.getByText('2 example donors')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Priya Natarajan/ }));
    const record = within(screen.getByTestId('donor-sheet'));
    expect(record.getByRole('heading', { name: 'Priya Natarajan' })).toBeInTheDocument();
    fireEvent.click(record.getByRole('button', { name: 'Tasks' }));
    expect(record.getByText('Lapsed 14 months; warm re-ask drafted')).toBeInTheDocument();
    expect(record.queryByText('Gift of $1,000, gala table')).toBeNull();
    fireEvent.change(search, { target: { value: 'no example matches' } });
    expect(screen.getByText('0 example donors')).toBeInTheDocument();
    expect(screen.getByText(/No donor matches that/)).toBeInTheDocument();
    for (const name of ['Group households', 'Import Donor List', 'Deepen this brief with Phil'])
      expect(screen.getByRole('button', { name })).toBeDisabled();
  });
});
