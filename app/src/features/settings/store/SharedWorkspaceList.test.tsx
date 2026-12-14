import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SharedWorkspaceList } from './SharedWorkspaceList';
import { FIXTURE_WORKSPACES } from './storeSharing.fixtures';

describe('SharedWorkspaceList', () => {
  afterEach(cleanup);

  it('renders status pills, button labels by status/selection, aria-controls, and fires onSelect', () => {
    const onSelect = vi.fn();
    render(
      <SharedWorkspaceList
        workspaces={FIXTURE_WORKSPACES}
        selectedId="ws-landlord-outreach"
        onSelect={onSelect}
        panelId="review-panel-1"
      />,
    );

    expect(screen.getByText('Listed')).toBeInTheDocument();
    expect(screen.getByText('In review')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();

    const manageRapid = screen.getByRole('button', {
      name: 'Manage Rapid Rehousing Placements',
    });
    expect(manageRapid).toHaveTextContent('Manage');
    expect(manageRapid).toHaveAttribute('aria-expanded', 'false');
    expect(manageRapid).toHaveAttribute('aria-controls', 'review-panel-1');

    const showingLandlord = screen.getByRole('button', {
      name: 'Showing review for Landlord Outreach',
    });
    expect(showingLandlord).toHaveTextContent('Showing review');
    expect(showingLandlord).toHaveAttribute('aria-expanded', 'true');

    const continueDraft = screen.getByRole('button', {
      name: 'Continue Move-in Supplies',
    });
    expect(continueDraft).toHaveTextContent('Continue');

    fireEvent.click(manageRapid);
    expect(onSelect).toHaveBeenCalledWith('ws-rapid-rehousing');
  });
});
