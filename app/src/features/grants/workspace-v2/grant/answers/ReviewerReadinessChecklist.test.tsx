import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ReviewerReadinessChecklist from './ReviewerReadinessChecklist';

/**
 * The checklist renders suggestions and lexicon chips for a covered section, an
 * honest empty state for an uncovered one, and one plain sentence that makes
 * clear the checks are suggestions, not requirements.
 */

describe('ReviewerReadinessChecklist', () => {
  it('renders suggestions for a covered section', () => {
    render(
      <ReviewerReadinessChecklist
        questionText="Statement of Need"
        answerText="Our community faces a documented gap."
      />,
    );
    expect(
      screen.getByRole('heading', { name: /before a reviewer reads this/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Suggestions')).toBeInTheDocument();
    // suggestions are framed as guidance
    expect(screen.getAllByText(/a strong section tends to/i).length).toBeGreaterThan(0);
  });

  it('frames the checks as suggestions, not requirements or guarantees', () => {
    render(<ReviewerReadinessChecklist questionText="Budget narrative" answerText="" />);
    expect(screen.getByText(/Suggestions, not requirements\./i)).toBeInTheDocument();
    expect(screen.queryByText(/advisory/i)).not.toBeInTheDocument();
  });

  it('shows an honest empty state for an uncovered section', () => {
    render(<ReviewerReadinessChecklist questionText="Upload your logo" answerText="" />);
    expect(screen.getByText(/No specific suggestions for this question/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Suggestions')).not.toBeInTheDocument();
  });

  it('renders the coverage summary line when coverage is provided and answered', () => {
    render(
      <ReviewerReadinessChecklist
        questionText="Statement of Need"
        answerText="Our community faces a documented gap."
        coverage={{ answered: true, cited: false }}
      />,
    );
    expect(screen.getByText(/No record backs this answer yet/i)).toBeInTheDocument();
  });

  it('shows a cited summary line when the answer carries a citation', () => {
    render(
      <ReviewerReadinessChecklist
        questionText="Statement of Need"
        answerText="Our community faces a documented gap."
        coverage={{ answered: true, cited: true }}
      />,
    );
    expect(screen.getByText(/A record from your workspace backs this answer/i)).toBeInTheDocument();
  });

  it('omits the coverage summary line when coverage is null or unanswered', () => {
    const { rerender } = render(
      <ReviewerReadinessChecklist
        questionText="Statement of Need"
        answerText="text"
        coverage={null}
      />,
    );
    expect(screen.queryByText(/backs this answer/i)).not.toBeInTheDocument();
    rerender(
      <ReviewerReadinessChecklist
        questionText="Statement of Need"
        answerText=""
        coverage={{ answered: false, cited: false }}
      />,
    );
    expect(screen.queryByText(/backs this answer/i)).not.toBeInTheDocument();
  });

  it('renders lexicon chips for the section', () => {
    render(
      <ReviewerReadinessChecklist
        questionText="Budget narrative with indirect cost rate"
        answerText="We budget indirect costs."
      />,
    );
    expect(screen.getByText(/Words reviewers expect here/i)).toBeInTheDocument();
  });
});
