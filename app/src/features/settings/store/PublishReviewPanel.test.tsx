import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublishReviewPanel } from './PublishReviewPanel';
import {
  FIXTURE_EXPECTED_COPY,
  FIXTURE_LOADED,
  FIXTURE_STATUS_VARIANTS,
  FIXTURE_WORKSPACES,
} from './storeSharing.fixtures';

describe('PublishReviewPanel', () => {
  afterEach(cleanup);

  it('renders in-review state with locked confirmations, terms link, Withdraw, and inline review notes', () => {
    const onWithdraw = vi.fn();
    render(
      <PublishReviewPanel
        id="panel-1"
        workspace={FIXTURE_WORKSPACES[1]}
        review={FIXTURE_LOADED.reviews['ws-landlord-outreach']}
        neverListPublicly={false}
        canManage
        busy={false}
        onSubmit={vi.fn()}
        onWithdraw={onWithdraw}
        onOpenWorkspace={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('region', { name: 'Landlord Outreach publish review' }),
    ).toBeInTheDocument();
    expect(screen.getByText(FIXTURE_EXPECTED_COPY.provenance)).toBeInTheDocument();

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[0]).toBeDisabled();
    expect(checkboxes[1]).toBeChecked();
    expect(checkboxes[1]).toBeDisabled();

    const termsLink = screen.getByRole('link', { name: 'Workspace Store sharing terms' });
    expect(termsLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(termsLink).toHaveAttribute('target', '_blank');

    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    expect(onWithdraw).toHaveBeenCalledTimes(1);

    const notesBtn = screen.getByRole('button', { name: 'View review notes' });
    expect(notesBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(notesBtn);
    expect(notesBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('No notes yet. A reviewer will write here.')).toBeInTheDocument();
  });

  it('shows blockers without checkboxes on a draft with blockers and invokes onOpenWorkspace', () => {
    const onOpenWorkspace = vi.fn();
    render(
      <PublishReviewPanel
        id="panel-2"
        workspace={FIXTURE_WORKSPACES[2]}
        review={FIXTURE_LOADED.reviews['ws-move-in-supplies']}
        neverListPublicly={false}
        canManage
        busy={false}
        onSubmit={vi.fn()}
        onWithdraw={vi.fn()}
        onOpenWorkspace={onOpenWorkspace}
      />,
    );

    expect(screen.getByText('Fix 2 things first.')).toBeInTheDocument();
    expect(screen.getByText(/Not confirmed yet\./)).toBeInTheDocument();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Submit for review' })).toBeDisabled();

    const openButtons = screen.getAllByRole('button', { name: 'Open workspace' });
    expect(openButtons).toHaveLength(2);
    fireEvent.click(openButtons[0]);
    expect(onOpenWorkspace).toHaveBeenCalledWith('custom:programs:move-in-supplies');
  });

  it('starts both confirmations unchecked for a ready draft and enables Submit only when both are ticked', () => {
    const onSubmit = vi.fn();
    const readyDraft = { ...FIXTURE_STATUS_VARIANTS.draft, blockerCount: 0 };
    const readyReview = {
      ...FIXTURE_LOADED.reviews['ws-move-in-supplies'],
      blockers: [],
    };

    render(
      <PublishReviewPanel
        id="panel-3"
        workspace={readyDraft}
        review={readyReview}
        neverListPublicly={false}
        canManage
        busy={false}
        onSubmit={onSubmit}
        onWithdraw={vi.fn()}
        onOpenWorkspace={vi.fn()}
      />,
    );

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0]).not.toBeChecked();
    expect(checkboxes[1]).not.toBeChecked();

    const submitBtn = screen.getByRole('button', { name: 'Submit for review' });
    expect(submitBtn).toBeDisabled();

    fireEvent.click(checkboxes[0]);
    expect(submitBtn).toBeDisabled();

    fireEvent.click(checkboxes[1]);
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);
    expect(onSubmit).toHaveBeenCalledWith({ noClientInfo: true, acceptedTerms: true });
  });
});
