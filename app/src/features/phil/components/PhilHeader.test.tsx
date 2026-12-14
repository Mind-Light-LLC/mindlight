import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PhilHeader } from './PhilHeader';

const baseProps = {
  onOpenWorkspaceToolsMenu: () => {},
};

describe('PhilHeader', () => {
  it('names the organization Phil is operating on', () => {
    render(<PhilHeader {...baseProps} nonprofit={{ id: 'np-1', name: 'All Peoples' }} />);
    expect(screen.getByTestId('phil-header-scope')).toHaveTextContent('All Peoples');
  });

  it('shows nothing rather than guessing when the organization has no name', () => {
    render(<PhilHeader {...baseProps} nonprofit={{ id: 'np-1' }} />);
    expect(screen.queryByTestId('phil-header-scope')).toBeNull();
  });

  it('shows nothing when a blank name is passed', () => {
    render(<PhilHeader {...baseProps} nonprofit={{ id: 'np-1', name: '   ' }} />);
    expect(screen.queryByTestId('phil-header-scope')).toBeNull();
  });

  it('survives a malformed nonprofit prop without throwing', () => {
    render(<PhilHeader {...baseProps} nonprofit="not-an-object" />);
    expect(screen.queryByTestId('phil-header-scope')).toBeNull();
  });

  it('omits the legacy right-side utility icons (home, workspace tools, rewind, column width)', () => {
    render(
      <PhilHeader
        {...baseProps}
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        onUndoLastTurn={() => {}}
        canUndoLastTurn
      />,
    );
    expect(screen.queryByRole('button', { name: 'Open workspace tools' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rewind last turn' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cycle Phil column width' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Complete your Mind Light profile' })).toBeNull();
  });

  it('renders the read-only banner when provided', () => {
    render(<PhilHeader {...baseProps} readOnlyBanner="This chat is read-only." />);
    expect(screen.getByText('This chat is read-only.')).toBeInTheDocument();
  });
});
