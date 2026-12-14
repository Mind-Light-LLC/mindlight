import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QuestionCitationsStrip, RequirementChips, WordBudgetMeter } from './QuestionCardParts';
import type { NofoQuestionView } from './answerModel';

const baseQuestion: NofoQuestionView = {
  id: 'q1',
  text: 'Describe CPS need',
  section: 'CLEO Studio',
  requirements: 'Cite FY26 data',
  wordLimit: 300,
  critical: true,
};

describe('QuestionCardParts', () => {
  it('renders requirement chips for section, required, word limit, and notes', () => {
    render(<RequirementChips question={baseQuestion} />);
    expect(screen.getByText('CLEO Studio')).toBeInTheDocument();
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(screen.getByText('300 word limit')).toBeInTheDocument();
    expect(screen.getByText('Cite FY26 data')).toBeInTheDocument();
  });

  it('returns null when a question has no chips', () => {
    const { container } = render(
      <RequirementChips
        question={{
          id: 'q2',
          text: 'Plain question',
          section: null,
          requirements: null,
          wordLimit: null,
          critical: false,
        }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows word budget with limit and without limit', () => {
    const { rerender } = render(<WordBudgetMeter words={117} wordLimit={300} />);
    expect(screen.getByText('117 / 300 words')).toBeInTheDocument();
    rerender(<WordBudgetMeter words={42} wordLimit={null} />);
    expect(screen.getByText('42 words')).toBeInTheDocument();
  });

  it('renders cited records strip and omits it when empty', () => {
    const { container, rerender } = render(<QuestionCitationsStrip citations={[]} />);
    expect(container).toBeEmptyDOMElement();

    rerender(
      <QuestionCitationsStrip
        citations={[{ kind: 'program', refId: 'r1', snippet: '1,680 K-12 students' }]}
      />,
    );
    expect(screen.getByLabelText('Citations')).toHaveTextContent('Program: 1,680 K-12 students');
  });
});
