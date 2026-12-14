import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilBlockCitations } from './PhilBlockCitations';
import type { PhilCitation } from '@/types/philEnvelope';

const PROGRAM: PhilCitation = {
  kind: 'program',
  programId: 'p1',
  sourceClass: 'verified_internal',
};
const CHUNK: PhilCitation = { kind: 'chunk', chunkId: 'ch1', score: 0.9 };

describe('PhilBlockCitations', () => {
  it('renders one PhilCitationPill per citation with the mapped label', () => {
    render(<PhilBlockCitations citations={[PROGRAM, CHUNK]} />);
    expect(screen.getAllByTestId('phil-citation-pill')).toHaveLength(2);
    // Labels come from the SAME mapPhilCitationsToSourceCitations mapper the
    // legacy inline-citation surface uses (one source of truth).
    expect(screen.getByText('Program')).toBeInTheDocument();
    expect(screen.getByText('Knowledge source')).toBeInTheDocument();
  });

  it('makes a tab-resolvable citation interactive and fires onCitationActivate with the raw citation', () => {
    const onCitationActivate = vi.fn();
    const { container } = render(
      <PhilBlockCitations citations={[PROGRAM]} onCitationActivate={onCitationActivate} />,
    );
    const button = container.querySelector<HTMLButtonElement>('[data-citation-id="program:p1"]');
    expect(button).not.toBeNull();
    expect(button).not.toBeDisabled();
    fireEvent.click(button as HTMLButtonElement);
    expect(onCitationActivate).toHaveBeenCalledTimes(1);
    expect(onCitationActivate).toHaveBeenCalledWith(PROGRAM);
  });

  it('renders a citation with no workspace tab as non-interactive even with a handler', () => {
    const onCitationActivate = vi.fn();
    const { container } = render(
      <PhilBlockCitations citations={[CHUNK]} onCitationActivate={onCitationActivate} />,
    );
    const button = container.querySelector<HTMLButtonElement>('[data-citation-id="chunk:ch1"]');
    expect(button).not.toBeNull();
    expect(button).toBeDisabled();
    fireEvent.click(button as HTMLButtonElement);
    expect(onCitationActivate).not.toHaveBeenCalled();
  });

  it('renders the pill but non-interactive when no handler is supplied', () => {
    const { container } = render(<PhilBlockCitations citations={[PROGRAM]} />);
    const button = container.querySelector<HTMLButtonElement>('[data-citation-id="program:p1"]');
    expect(button).toBeDisabled();
  });

  /**
   * The live "Finances snapshot" (2026-11-13) cited three transactions and
   * showed three identical "Source" pills. This is that exact payload.
   */
  it('shows one named, Finances-coloured pill for three cited transactions, never "Source"', () => {
    const tx = (transactionId: string): PhilCitation => ({
      kind: 'transaction',
      transactionId,
      field: 'amount',
      period: '2026-08-04',
    });
    render(<PhilBlockCitations citations={[tx('t1'), tx('t2'), tx('t3')]} />);
    const pills = screen.getAllByTestId('phil-citation-pill');
    expect(pills).toHaveLength(1);
    expect(pills[0]).toHaveTextContent('3 transactions since Aug 4, 2026');
    expect(pills[0].querySelector('[data-tone]')).toHaveAttribute('data-tone', '#22c55e');
    expect(screen.getByTestId('phil-block-citations')).toHaveTextContent(/^From/);
    expect(screen.queryByText('Source')).toBeNull();
  });

  it('keeps the warning dot and says so plainly on a weak match', () => {
    render(
      <PhilBlockCitations
        citations={[{ kind: 'donation', donationId: 'd1', sourceClass: 'grounded_fallback' }]}
      />,
    );
    const button = screen.getByRole('button', { name: 'Weak match, review it · Donation' });
    expect(button.querySelector('[data-tone]')).toBeNull();
  });

  it('renders nothing for an absent or empty citation list', () => {
    const { container, rerender } = render(<PhilBlockCitations citations={[]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<PhilBlockCitations citations={undefined} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<PhilBlockCitations citations={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
