import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuestionSwitcherBar } from './QuestionSwitcherBar';
import type { AnswerValue, EvidenceRefView, NofoQuestionView } from './answerModel';

const questions: NofoQuestionView[] = [
  {
    id: 'q1',
    text: 'Describe CPS need',
    section: 'Need',
    requirements: null,
    wordLimit: 300,
    critical: true,
  },
  {
    id: 'q2',
    text: 'Provide budget narrative',
    section: 'Budget',
    requirements: null,
    wordLimit: 250,
    critical: false,
  },
];

describe('QuestionSwitcherBar', () => {
  it('renders nothing when there is only one question', () => {
    const { container } = render(
      <QuestionSwitcherBar
        questions={[questions[0]]}
        answers={new Map()}
        evidence={new Map()}
        selectedId="q1"
        showAll={false}
        onSelect={vi.fn()}
        onToggleShowAll={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('switches active question and toggles Show all', () => {
    const onSelect = vi.fn();
    const onToggleShowAll = vi.fn();
    const answers = new Map<string, AnswerValue>([['q1', { content: 'Answered', wordCount: 1 }]]);
    const evidence = new Map<string, EvidenceRefView[]>([
      ['q1', [{ kind: 'program', refId: 'p1', snippet: 'Log' }]],
    ]);

    render(
      <QuestionSwitcherBar
        questions={questions}
        answers={answers}
        evidence={evidence}
        selectedId="q1"
        showAll={false}
        onSelect={onSelect}
        onToggleShowAll={onToggleShowAll}
      />,
    );

    expect(screen.getByRole('button', { name: /Q1.*Need/i })).toHaveAttribute(
      'aria-current',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: /Q2.*Budget/i }));
    expect(onSelect).toHaveBeenCalledWith('q2');

    fireEvent.click(screen.getByRole('button', { name: /Show all \(2\)/i }));
    expect(onToggleShowAll).toHaveBeenCalledTimes(1);
  });
});
