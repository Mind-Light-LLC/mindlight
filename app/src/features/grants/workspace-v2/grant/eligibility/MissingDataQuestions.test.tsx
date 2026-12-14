import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import MissingDataQuestions from './MissingDataQuestions';

/**
 * The missing-data section is a first-class, honest surface: it lists the
 * needs_review criteria with their questions and the fields that would resolve
 * them, and renders nothing when there is nothing to ask.
 */

describe('MissingDataQuestions', () => {
  it('renders each item with its question and field labels', () => {
    render(
      <MissingDataQuestions
        items={[
          {
            criterionLabel: '501(c)(3) status required',
            question: 'What is the IRS subsection?',
            fieldLabels: ['IRS tax-exempt subsection'],
          },
          {
            criterionLabel: 'Operating budget',
            question: 'What is the annual revenue?',
            fieldLabels: ['Annual revenue'],
          },
        ]}
      />,
    );
    expect(screen.getByTestId('missing-data-questions')).toBeInTheDocument();
    expect(screen.getAllByTestId('missing-data-item')).toHaveLength(2);
    expect(screen.getByText('What is the IRS subsection?')).toBeInTheDocument();
    const fields = screen.getAllByTestId('missing-data-fields');
    expect(fields[0]).toHaveTextContent('IRS tax-exempt subsection');
  });

  it('renders nothing when the list is empty', () => {
    const { container } = render(<MissingDataQuestions items={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
