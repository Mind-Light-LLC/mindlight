import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import AnswerSourceBadge from './AnswerSourceBadge';

/**
 * The badge shows "Backed by a record" for an answered, cited question, "No
 * record yet" for an answered, uncited one, and nothing at all for an unanswered
 * question (no fabricated chip). The accessible names stay stable for readers.
 */

describe('AnswerSourceBadge', () => {
  it('shows the backed indicator for an answered, cited question', () => {
    render(<AnswerSourceBadge answered cited />);
    expect(screen.getByLabelText('This answer is cited')).toBeInTheDocument();
    expect(screen.getByText('Backed by a record')).toBeInTheDocument();
  });

  it('shows the not-yet indicator for an answered, uncited question', () => {
    render(<AnswerSourceBadge answered cited={false} />);
    expect(screen.getByLabelText('This answer needs a source')).toBeInTheDocument();
    expect(screen.getByText('No record yet')).toBeInTheDocument();
  });

  it('shows citation count when multiple records back the answer and stays top-aligned', () => {
    render(<AnswerSourceBadge answered cited citationCount={3} />);
    const badge = screen.getByLabelText('This answer is cited');
    expect(badge).toHaveTextContent('Backed by 3 records');
    expect(badge).toHaveStyle({ alignSelf: 'flex-start' });
  });

  it('renders nothing for an unanswered question', () => {
    const { container } = render(<AnswerSourceBadge answered={false} cited={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});
