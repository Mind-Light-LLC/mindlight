import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import FunderFit from './FunderFit';

describe('FunderFit', () => {
  it('identifies sample matches without offering a record write or claiming live search', () => {
    render(<FunderFit />);
    expect(screen.getByText(/Illustrative funder matches/)).toBeInTheDocument();
    expect(screen.getByText(/No grant record is added/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add a NOFO' })).not.toBeInTheDocument();
    expect(screen.queryByText(/searches the live web/)).not.toBeInTheDocument();
  });

  it('updates the example reasons when a funder is selected', () => {
    render(<FunderFit />);
    fireEvent.click(screen.getByRole('button', { name: /State Arts Council/ }));
    expect(
      within(screen.getByTestId('funder-why')).getByRole('heading', {
        name: 'State Arts Council',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Requires a matching grant/)).toBeInTheDocument();
  });
});
