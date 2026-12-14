import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WorkspaceSplitPane } from '../WorkspaceSplitPane';

describe('WorkspaceSplitPane', () => {
  it('renders primary and secondary columns and falls back to single when secondary is absent', () => {
    const { rerender } = render(
      <WorkspaceSplitPane
        primary={<div>Primary table content</div>}
        secondary={<div>Secondary inspector rail</div>}
        secondaryPosition="left"
        stickySecondary={true}
      />,
    );

    expect(screen.getByTestId('workspace-split-pane-primary')).toHaveTextContent(
      'Primary table content',
    );
    expect(screen.getByTestId('workspace-split-pane-secondary')).toHaveTextContent(
      'Secondary inspector rail',
    );

    rerender(<WorkspaceSplitPane primary={<div>Solo primary content</div>} />);
    expect(screen.getByTestId('workspace-split-pane')).toHaveAttribute('data-layout', 'single');
    expect(screen.queryByTestId('workspace-split-pane-secondary')).not.toBeInTheDocument();
  });
});
