import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PhilClarifyQuestionChips } from './PhilClarifyQuestionChips';
import type { PhilClarifyQuestion } from '@/types/philEnvelope';

const ONE: PhilClarifyQuestion[] = [
  {
    header: 'Funder',
    question: 'Which funder are you targeting?',
    options: [
      { label: 'Ford Foundation', description: 'Your open pipeline match' },
      { label: 'A federal NOFO' },
    ],
  },
];

const TWO: PhilClarifyQuestion[] = [
  ...ONE,
  {
    header: 'Goal',
    question: 'Fundraising target?',
    options: [{ label: 'Under $10K' }, { label: '$10K-$50K' }],
  },
];

describe('PhilClarifyQuestionChips (the in-thread record of an ask)', () => {
  it('records the question Phil asked in plain prose, with no stepper and nothing to press', () => {
    render(<PhilClarifyQuestionChips questions={ONE} interactive={false} />);
    expect(screen.getByTestId('phil-clarify-record')).toHaveTextContent(
      'Which funder are you targeting?',
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Funder')).toBeNull();
    expect(screen.queryByText(/Question 1 of/)).toBeNull();
  });

  it('records all questions in the batch that ask-first put to the person', () => {
    render(<PhilClarifyQuestionChips questions={TWO} />);
    expect(screen.getByText('Which funder are you targeting?')).toBeInTheDocument();
    expect(screen.getByText('Fundraising target?')).toBeInTheDocument();
  });

  it('never asks or sends, even when a host still passes the old interactive props', () => {
    const onExecuteUiAction = vi.fn();
    render(
      <PhilClarifyQuestionChips
        questions={ONE}
        interactive
        onExecuteUiAction={onExecuteUiAction}
      />,
    );
    fireEvent.click(screen.getByTestId('phil-clarify-record'));
    expect(screen.queryByRole('button')).toBeNull();
    expect(onExecuteUiAction).not.toHaveBeenCalled();
  });

  it('renders nothing when the turn asked nothing', () => {
    const { container } = render(<PhilClarifyQuestionChips questions={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
