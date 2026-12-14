import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import GrantsBoard from './GrantsBoard';

describe('GrantsBoard', () => {
  it('keeps decorative workspace controls out of the interactive preview', () => {
    render(<GrantsBoard />);
    expect(screen.getByText(/This is an example grant board/)).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    for (const name of ['Find grants for us', 'Start writing', 'By person', 'By grant']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('keeps the stage filter and empty state usable', () => {
    render(<GrantsBoard />);
    fireEvent.click(screen.getByRole('button', { name: 'Awarded' }));
    expect(screen.getByText('1 grant on the board')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Submitted' }));
    expect(screen.getByText('Nothing in this stage yet.')).toBeInTheDocument();
  });
});
