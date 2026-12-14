import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LandingModelsSection } from './LandingModelsSection';

describe('LandingModelsSection', () => {
  it('renders the fine-tuned Gemma 4 31B AWS stack and switches active adapter cards', () => {
    const { container } = render(<LandingModelsSection />);
    expect(container.querySelector('#sec-model')).toHaveAttribute('tabindex', '-1');
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /Your record in the middle, wired to the right model for each job\./i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Gemma 4 31B · Mind Light AWS/i)).toBeInTheDocument();

    const routerCard = screen.getByRole('button', { name: /phil-31b-router/i });
    const drafterCard = screen.getByRole('button', { name: /phil-31b-drafter/i });

    expect(routerCard).toHaveAttribute('aria-pressed', 'true');
    expect(drafterCard).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(drafterCard);
    expect(drafterCard).toHaveAttribute('aria-pressed', 'true');
    expect(routerCard).toHaveAttribute('aria-pressed', 'false');
  });
});
