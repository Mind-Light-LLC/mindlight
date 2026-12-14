import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';
import { PhilCardRenderer } from '../PhilCardRenderer';
import fixture from './__fixtures__/reviewChecksCard.fixture.json';
import { PhilReviewChecksCard } from './PhilReviewChecksCard';
import { reviewChecksCardView, type ReviewChecksView } from './reviewChecksCardData';

const FIXTURE: PhilCard = fixture;

const FIX_ACTION: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Move $1,350 from indirect to program staff',
  actionKind: 'assistant_action',
  target: 'grant-budget-rebalance',
  args: {},
  risk: 'commits_on_approve',
};

function viewOf(card: PhilCard): ReviewChecksView {
  const view = reviewChecksCardView(card);
  if (!view) throw new Error('fixture must parse');
  return view;
}

describe('PhilReviewChecksCard', () => {
  it('shows the title, whose work it is, the tally and every check with its reason', () => {
    render(<PhilReviewChecksCard card={FIXTURE} view={viewOf(FIXTURE)} />);
    expect(screen.getByRole('heading', { name: 'Hartwell budget check' })).toBeInTheDocument();
    expect(
      screen.getByText("Maria Chen's version, against Hartwell's 2027 guidelines"),
    ).toBeInTheDocument();
    expect(screen.getByTestId('phil-review-author')).toHaveTextContent(
      /Work by Maria Chen, edited/,
    );
    expect(screen.getByTestId('phil-review-tally')).toHaveTextContent('3 of 5 pass');

    const rows = screen.getAllByTestId('phil-review-check');
    expect(rows.map((row) => row.getAttribute('data-status'))).toEqual([
      'pass',
      'pass',
      'flag',
      'pass',
      'flag',
    ]);
    const indirect = rows[2] as HTMLElement;
    expect(indirect).toHaveTextContent("Flagged: Indirect rate is over Hartwell's limit");
    expect(within(indirect).getByText('18%').tagName).toBe('STRONG');
    expect(indirect).toHaveTextContent('That is $1,350 too much.');
  });

  it('shows the staged fix before and after, and the item only a person can do', () => {
    render(<PhilReviewChecksCard card={FIXTURE} view={viewOf(FIXTURE)} />);
    const fix = screen.getByTestId('phil-review-fix');
    expect(fix).toHaveTextContent('Fix the indirect rate');
    expect(fix).toHaveTextContent('Before');
    expect(fix).toHaveTextContent('Indirect $8,100 (18%), Program staff $21,000');
    expect(fix).toHaveTextContent('Indirect $6,750 (15%), Program staff $22,350');
    expect(screen.getByTestId('phil-review-needs-person')).toHaveTextContent(
      "Phil can't give board approval.",
    );
  });

  it('offers no Fix it control when the card carries no approve step', () => {
    render(<PhilReviewChecksCard card={FIXTURE} view={viewOf(FIXTURE)} onApplyActions={vi.fn()} />);
    expect(screen.queryByTestId('phil-review-fix-approve')).toBeNull();
  });

  it('hands the approve step to the governed runner and executes nothing itself', () => {
    const onApply = vi.fn();
    const card: PhilCard = { ...FIXTURE, actions: [FIX_ACTION] };
    render(<PhilReviewChecksCard card={card} view={viewOf(card)} onApplyActions={onApply} />);
    fireEvent.click(screen.getByTestId('phil-review-fix-approve'));
    expect(onApply).toHaveBeenCalledWith([FIX_ACTION], card);
  });

  it('disables Fix it on a read-only thread or with no runner', () => {
    const card: PhilCard = { ...FIXTURE, actions: [FIX_ACTION] };
    const { rerender } = render(
      <PhilReviewChecksCard
        card={card}
        view={viewOf(card)}
        onApplyActions={vi.fn()}
        allowApply={false}
      />,
    );
    expect(screen.getByTestId('phil-review-fix-approve')).toBeDisabled();
    rerender(<PhilReviewChecksCard card={card} view={viewOf(card)} />);
    expect(screen.getByTestId('phil-review-fix-approve')).toBeDisabled();
  });

  it('reads all pass when every check passes, and leaves out empty sections', () => {
    const card: PhilCard = {
      id: 'all-pass',
      kind: 'review_checks',
      title: 'Expense report check',
      data: { checks: [{ label: 'Receipts attached', status: 'pass' }] },
    };
    render(<PhilReviewChecksCard card={card} view={viewOf(card)} />);
    expect(screen.getByTestId('phil-review-tally')).toHaveTextContent('1 of 1 pass');
    expect(screen.queryByTestId('phil-review-author')).toBeNull();
    expect(screen.queryByTestId('phil-review-fix')).toBeNull();
    expect(screen.queryByTestId('phil-review-needs-person')).toBeNull();
  });
});

describe('PhilCardRenderer with review_checks', () => {
  it('renders the review checks card for the shared fixture', () => {
    render(<PhilCardRenderer card={FIXTURE} />);
    expect(screen.getByTestId('phil-review-checks-card')).toHaveAttribute(
      'data-card-kind',
      'review_checks',
    );
    expect(screen.queryByTestId('phil-card-kind')).toBeNull();
  });

  it('passes the governed runner through to the fix', () => {
    const onApply = vi.fn();
    const card: PhilCard = { ...FIXTURE, actions: [FIX_ACTION] };
    render(<PhilCardRenderer card={card} onApplyActions={onApply} />);
    fireEvent.click(screen.getByTestId('phil-review-fix-approve'));
    expect(onApply).toHaveBeenCalledWith([FIX_ACTION], card);
  });

  it('falls back to the generic card when the shape is unknown', () => {
    const card: PhilCard = {
      id: 'odd',
      kind: 'review_checks',
      title: 'Budget check',
      summary: 'Phil could not read the checks.',
      data: { checks: [{ name: 'no label or status' }] },
    };
    render(<PhilCardRenderer card={card} />);
    expect(screen.queryByTestId('phil-review-checks-card')).toBeNull();
    expect(screen.getByTestId('phil-card')).toHaveAttribute('data-card-kind', 'review_checks');
    expect(screen.getByText('Budget check')).toBeInTheDocument();
    expect(screen.getByText('Phil could not read the checks.')).toBeInTheDocument();
  });
});
