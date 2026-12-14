import React from 'react';
import { render, renderHook, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { usePhilAwaitingDraftCount } from '../runtime/philAwaitingDrafts';
import { describe, expect, it, vi } from 'vitest';
import { PhilStagedCommitCard } from './PhilStagedCommitCard';
import type { StagedCommitAction } from '../runtime/stagedCommitAction';

/** A controlled composer named like Phil's, standing in for PhilInputArea. */
function Composer({ onSend }: { onSend: (text: string) => void }) {
  const [value, setValue] = React.useState('');
  return (
    <textarea
      aria-label="Message Phil"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onSend(value);
      }}
    />
  );
}

const okOutcome = { ok: true, disabled: false, text: 'Done.' };

function renderCard(
  action: StagedCommitAction,
  onApprove = vi.fn().mockResolvedValue(okOutcome),
  allowApprove = true,
) {
  render(
    <PhilStagedCommitCard action={action} allowApprove={allowApprove} onApprove={onApprove} />,
  );
  return { onApprove };
}

describe('PhilStagedCommitCard', () => {
  it('counts as waiting for approval until it is approved, so the composer orb can say so', async () => {
    const count = renderHook(() => usePhilAwaitingDraftCount());
    renderCard({ kind: 'grant_submit', applicationId: 'app-1' });
    expect(count.result.current).toBe(1);
    fireEvent.click(screen.getByTestId('phil-staged-commit-approve'));
    await waitFor(() => expect(count.result.current).toBe(0));
  });

  it('does not wait on a person who cannot approve it', () => {
    const count = renderHook(() => usePhilAwaitingDraftCount());
    renderCard({ kind: 'grant_submit', applicationId: 'app-1' }, undefined, false);
    expect(count.result.current).toBe(0);
  });

  it('approves a grant_submit and executes only on the explicit click', async () => {
    const { onApprove } = renderCard({ kind: 'grant_submit', applicationId: 'app-1' });
    // Rendering executes nothing.
    expect(onApprove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('phil-staged-commit-approve'));
    await waitFor(() => expect(onApprove).toHaveBeenCalledTimes(1));
    expect(onApprove).toHaveBeenCalledWith({ kind: 'grant_submit', applicationId: 'app-1' });
    await waitFor(() =>
      expect(screen.getByTestId('phil-staged-commit-receipt')).toHaveTextContent('Done.'),
    );
  });

  const EXPENSE: StagedCommitAction = {
    kind: 'expense_categorize',
    transactionId: 'txn-1',
    currentFunctionType: 'management',
    description: 'SYSCO FOOD SERVICE',
    amount: 412.8,
    transactionDate: '2026-08-12',
    vendorName: 'Sysco',
  };

  it('gates expense_categorize behind a class the human picks (never prefilled)', async () => {
    const { onApprove } = renderCard(EXPENSE);
    const approve = screen.getByTestId('phil-staged-commit-approve');

    // No class chosen: disabled. Nothing is preselected, so the card cannot be
    // approved on a value Phil supplied.
    expect(approve).toBeDisabled();
    expect(screen.getByTestId('phil-staged-commit-class-program')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByTestId('phil-staged-commit-class-management')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByTestId('phil-staged-commit-class-fundraising')).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    fireEvent.click(screen.getByTestId('phil-staged-commit-class-program'));
    expect(approve).toBeEnabled();

    fireEvent.click(approve);
    await waitFor(() => expect(onApprove).toHaveBeenCalledTimes(1));
    expect(onApprove).toHaveBeenCalledWith({
      kind: 'expense_categorize',
      transactionId: 'txn-1',
      functionType: 'program',
    });
  });

  it('shows the class the row already carries, so the human sees what changes', () => {
    renderCard(EXPENSE);
    expect(screen.getByTestId('phil-staged-commit-class-current')).toHaveTextContent(
      'Currently management',
    );
  });

  it('sends the LAST class pressed, not the first', async () => {
    const { onApprove } = renderCard(EXPENSE);
    fireEvent.click(screen.getByTestId('phil-staged-commit-class-program'));
    fireEvent.click(screen.getByTestId('phil-staged-commit-class-fundraising'));
    fireEvent.click(screen.getByTestId('phil-staged-commit-approve'));
    await waitFor(() => expect(onApprove).toHaveBeenCalledTimes(1));
    expect(onApprove).toHaveBeenCalledWith(
      expect.objectContaining({ functionType: 'fundraising' }),
    );
  });

  it('renders no class picker for a kind that does not take one', () => {
    renderCard({ kind: 'grant_submit', applicationId: 'app-1' });
    expect(screen.queryByTestId('phil-staged-commit-class-inputs')).not.toBeInTheDocument();
  });

  it('reject writes nothing and never calls the executor', () => {
    const { onApprove } = renderCard({ kind: 'grant_submit', applicationId: 'app-1' });
    fireEvent.click(screen.getByTestId('phil-staged-commit-reject'));
    expect(onApprove).not.toHaveBeenCalled();
    expect(screen.getByTestId('phil-staged-commit-rejected')).toBeInTheDocument();
    // The approve affordance is gone after rejection.
    expect(screen.queryByTestId('phil-staged-commit-approve')).not.toBeInTheDocument();
  });

  it('gates a funded grant_outcome behind a required amount (money stays gated)', async () => {
    const { onApprove } = renderCard({ kind: 'grant_outcome', applicationId: 'app-1' });
    const approve = screen.getByTestId('phil-staged-commit-approve');
    // No verdict yet: disabled.
    expect(approve).toBeDisabled();

    fireEvent.click(screen.getByTestId('phil-staged-commit-verdict-funded'));
    // Funded but no amount: still disabled.
    expect(approve).toBeDisabled();

    fireEvent.change(screen.getByTestId('phil-staged-commit-amount'), {
      target: { value: '5000' },
    });
    expect(approve).not.toBeDisabled();

    fireEvent.click(approve);
    await waitFor(() => expect(onApprove).toHaveBeenCalledTimes(1));
    expect(onApprove).toHaveBeenCalledWith({
      kind: 'grant_outcome',
      applicationId: 'app-1',
      outcome: 'funded',
      awardedAmount: 5000,
      decisionNotes: null,
    });
  });

  it('allows a declined grant_outcome with no amount and sends a null awarded amount', async () => {
    const { onApprove } = renderCard({ kind: 'grant_outcome', applicationId: 'app-2' });
    fireEvent.click(screen.getByTestId('phil-staged-commit-verdict-declined'));
    const approve = screen.getByTestId('phil-staged-commit-approve');
    expect(approve).not.toBeDisabled();
    // No amount field is shown for a declined decision.
    expect(screen.queryByTestId('phil-staged-commit-amount')).not.toBeInTheDocument();

    fireEvent.click(approve);
    await waitFor(() => expect(onApprove).toHaveBeenCalled());
    expect(onApprove).toHaveBeenCalledWith({
      kind: 'grant_outcome',
      applicationId: 'app-2',
      outcome: 'declined',
      awardedAmount: null,
      decisionNotes: null,
    });
  });

  it('disables approval in a read-only thread', () => {
    renderCard({ kind: 'grant_submit', applicationId: 'app-1' }, vi.fn(), false);
    expect(screen.getByTestId('phil-staged-commit-approve')).toBeDisabled();
    expect(screen.getByText(/read-only shared threads/i)).toBeInTheDocument();
  });

  it('surfaces an executor failure honestly and claims no success', async () => {
    const onApprove = vi
      .fn()
      .mockRejectedValue(new Error('You do not have access to this workspace'));
    renderCard({ kind: 'grant_submit', applicationId: 'app-1' }, onApprove);
    fireEvent.click(screen.getByTestId('phil-staged-commit-approve'));
    await waitFor(() =>
      expect(screen.getByTestId('phil-staged-commit-receipt')).toHaveTextContent(
        'You do not have access to this workspace',
      ),
    );
  });

  it('renders the staged single-field edit for mission_edit', () => {
    renderCard({
      kind: 'mission_edit',
      section: 'pillar',
      entityId: 'p1',
      field: 'name',
      newValue: 'Youth literacy',
      rationale: 'Board decision.',
      citations: [],
    });
    expect(screen.getByText(/Youth literacy/)).toBeInTheDocument();
    expect(screen.getByText(/Board decision\./)).toBeInTheDocument();
  });

  describe('as the editable draft card', () => {
    const MISSION_EDIT: StagedCommitAction = {
      kind: 'mission_edit',
      section: 'pillar',
      entityId: 'p1',
      field: 'name',
      newValue: 'Youth literacy',
      rationale: 'Board decision.',
      citations: [],
    };

    it('names the kind of draft and says nothing changes until a person approves', () => {
      renderCard({ kind: 'grant_submit', applicationId: 'app-1' });
      expect(screen.getByTestId('phil-staged-commit-eyebrow')).toHaveTextContent(
        'Draft · Grant submission',
      );
      expect(screen.getByTestId('phil-staged-commit-lock')).toHaveTextContent(
        'Nothing changes until you approve',
      );
      expect(screen.getByRole('region', { name: 'Submit grant application' })).toBeInTheDocument();
    });

    it('reads the facts the staged row carries out as fields, never inventing one', () => {
      renderCard(EXPENSE);
      const fields = within(screen.getByTestId('phil-staged-commit-fields'));
      expect(fields.getByText('Vendor')).toBeInTheDocument();
      expect(fields.getByText('Sysco')).toBeInTheDocument();
      expect(fields.getByText('$412.80')).toBeInTheDocument();
      expect(fields.getByText('Aug 12, 2026')).toBeInTheDocument();

      renderCard({ ...EXPENSE, vendorName: null, amount: null, transactionDate: null });
      expect(screen.getAllByTestId('phil-staged-commit-fields')).toHaveLength(1);
    });

    it('turns into an approved receipt once the approval goes through', async () => {
      renderCard({ kind: 'grant_submit', applicationId: 'app-1' });
      fireEvent.click(screen.getByTestId('phil-staged-commit-approve'));
      await waitFor(() =>
        expect(screen.getByTestId('phil-staged-commit-eyebrow')).toHaveTextContent(
          'Approved · Grant submission',
        ),
      );
      expect(screen.queryByTestId('phil-staged-commit-approve')).toBeNull();
      expect(screen.queryByTestId('phil-staged-commit-lock')).toBeNull();
    });

    it('keeps a failed approval a draft, with no approve left to press', async () => {
      const onApprove = vi.fn().mockResolvedValue({ ok: false, disabled: false, text: '' });
      renderCard({ kind: 'grant_submit', applicationId: 'app-1' }, onApprove);
      fireEvent.click(screen.getByTestId('phil-staged-commit-approve'));
      await waitFor(() =>
        expect(screen.getByTestId('phil-staged-commit-receipt')).toHaveTextContent(
          'Nothing was written. Please review and try again.',
        ),
      );
      expect(screen.getByTestId('phil-staged-commit-eyebrow')).toHaveTextContent('Draft');
      expect(screen.queryByTestId('phil-staged-commit-approve')).toBeNull();
    });

    it('holds every control while the approval runs, so Reject cannot claim nothing changed', async () => {
      let settle: (value: typeof okOutcome) => void = () => {};
      const onApprove = vi.fn(
        () =>
          new Promise<typeof okOutcome>((resolve) => {
            settle = resolve;
          }),
      );
      renderCard({ kind: 'grant_submit', applicationId: 'app-1' }, onApprove);
      fireEvent.click(screen.getByTestId('phil-staged-commit-approve'));
      await waitFor(() =>
        expect(screen.getByTestId('phil-staged-commit-approve')).toHaveTextContent('Working…'),
      );
      expect(screen.getByTestId('phil-staged-commit-approve')).toBeDisabled();
      expect(screen.getByTestId('phil-staged-commit-reject')).toBeDisabled();
      settle(okOutcome);
      await waitFor(() => expect(screen.getByTestId('phil-staged-commit-receipt')).toBeTruthy());
    });

    it('Edit draft asks Phil for the change in the composer and writes nothing', () => {
      const onApprove = vi.fn().mockResolvedValue(okOutcome);
      const onSend = vi.fn();
      render(
        <>
          <PhilStagedCommitCard action={MISSION_EDIT} allowApprove onApprove={onApprove} />
          <Composer onSend={onSend} />
        </>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Edit draft' }));
      const composer = screen.getByRole('textbox', { name: 'Message Phil' });
      expect(composer).toHaveValue('Change this draft: ');
      expect(composer).toHaveFocus();
      expect(onSend).not.toHaveBeenCalled();
      expect(onApprove).not.toHaveBeenCalled();
      expect(screen.getByTestId('phil-staged-commit-approve')).toBeEnabled();
    });

    it('offers Edit draft only where Phil wrote the content, and holds it in a read-only thread', () => {
      renderCard({ kind: 'grant_submit', applicationId: 'app-1' });
      expect(screen.queryByRole('button', { name: 'Edit draft' })).toBeNull();
      renderCard(EXPENSE);
      expect(screen.queryByRole('button', { name: 'Edit draft' })).toBeNull();
      renderCard(MISSION_EDIT, vi.fn(), false);
      expect(screen.getByRole('button', { name: 'Edit draft' })).toBeDisabled();
    });

    it('reads a new skill out with the command it adds', () => {
      renderCard({
        kind: 'skill_builder',
        slug: 'thank-donors',
        title: 'Thank donors',
        recipe: { steps: [] },
      });
      expect(screen.getByTestId('phil-staged-commit-eyebrow')).toHaveTextContent(
        'Draft · New skill',
      );
      expect(
        within(screen.getByTestId('phil-staged-commit-fields')).getByText('/thank-donors'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit draft' })).toBeEnabled();
    });
  });

  describe('shows what a mission_edit would replace', () => {
    const edit: StagedCommitAction = {
      kind: 'mission_edit',
      section: 'mission',
      entityId: null,
      field: 'statement',
      newValue: 'We help every family in the county read together.',
      rationale: 'Board decision.',
      citations: [],
    };

    it('renders the current value beside the proposed one once the read resolves', async () => {
      render(
        <PhilStagedCommitCard
          action={edit}
          allowApprove
          onApprove={vi.fn().mockResolvedValue(okOutcome)}
          readCurrentValue={async () => ({ ok: true, value: 'We help families read.' })}
        />,
      );
      const proposed = screen.getByTestId('phil-staged-commit-preview');
      expect(proposed).toHaveTextContent('Proposed');
      expect(proposed).toHaveTextContent('We help every family in the county read together.');
      await waitFor(() =>
        expect(screen.getByTestId('phil-staged-commit-current')).toHaveTextContent(
          'Now: We help families read.',
        ),
      );
    });

    it('says the field is empty rather than inventing a current value', async () => {
      render(
        <PhilStagedCommitCard
          action={edit}
          allowApprove
          onApprove={vi.fn().mockResolvedValue(okOutcome)}
          readCurrentValue={async () => ({ ok: true, value: null })}
        />,
      );
      await waitFor(() =>
        expect(screen.getByTestId('phil-staged-commit-current')).toHaveTextContent('Now: empty'),
      );
    });

    it('shows no "now" line when the read fails or no reader is injected', async () => {
      const { unmount } = render(
        <PhilStagedCommitCard
          action={edit}
          allowApprove
          onApprove={vi.fn().mockResolvedValue(okOutcome)}
          readCurrentValue={async () => ({ ok: false })}
        />,
      );
      await waitFor(() => expect(screen.getByTestId('phil-staged-commit-preview')).toBeTruthy());
      expect(screen.queryByTestId('phil-staged-commit-current')).toBeNull();
      unmount();
      renderCard(edit);
      expect(screen.queryByTestId('phil-staged-commit-current')).toBeNull();
    });
  });
});
