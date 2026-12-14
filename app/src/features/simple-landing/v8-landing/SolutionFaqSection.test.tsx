import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SolutionFaqSection } from './SolutionFaqSection';
import { SOLUTION_FAQS } from './solutionFaqData';

describe('SolutionFaqSection', () => {
  it('renders 6 tailored FAQs for each solution slug and expands an answer on click', () => {
    expect(SOLUTION_FAQS.nonprofits.length).toBe(6);
    expect(SOLUTION_FAQS.funders.length).toBe(6);
    expect(SOLUTION_FAQS.communities.length).toBe(6);

    render(<SolutionFaqSection slug="nonprofits" />);
    expect(screen.getByRole('heading', { name: 'FAQs' })).toBeInTheDocument();

    const firstTrigger = screen.getByRole('button', {
      name: SOLUTION_FAQS.nonprofits[0].question,
    });
    expect(firstTrigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(firstTrigger);
    expect(firstTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(SOLUTION_FAQS.nonprofits[0].answer)).toBeInTheDocument();
  });
});
