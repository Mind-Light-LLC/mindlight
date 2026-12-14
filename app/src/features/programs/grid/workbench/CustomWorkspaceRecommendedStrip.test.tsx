import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomWorkspaceRecommendedStrip } from './CustomWorkspaceRecommendedStrip';

describe('CustomWorkspaceRecommendedStrip', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders unplaced recommendations, adds a card on click, and persists dismissal', () => {
    const onAdd = vi.fn();
    const onPhil = vi.fn();

    render(
      <CustomWorkspaceRecommendedStrip
        scopeKey="np-1:cases"
        workspaceLabel="Case Management"
        recommendations={[
          { key: 'directory', title: 'Programs', reason: 'Manage active programs' },
          { key: 'reports', title: 'Funder reports', reason: 'Track report dates' },
        ]}
        placedKeys={new Set(['reports'])}
        onAddCard={onAdd}
        onDraftWithPhil={onPhil}
      />,
    );

    expect(screen.queryByTestId('custom-ws-rec-add-reports')).toBeNull();
    fireEvent.click(screen.getByTestId('custom-ws-rec-add-directory'));
    expect(onAdd).toHaveBeenCalledWith('directory');

    fireEvent.click(screen.getByTestId('custom-ws-rec-phil'));
    expect(onPhil).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('custom-ws-rec-dismiss'));
    expect(screen.queryByTestId('custom-ws-recommended-strip')).toBeNull();
  });
});
