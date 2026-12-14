import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilAssistantMessageHeader } from './PhilAssistantMessageHeader';

/**
 * The speaker row above every reply (orb, "Phil", "Thinking · 6s") was removed
 * on 2026-11-12, founder direction: the sheet already says Phil, and the timer
 * made a working turn say it was thinking twice. What is left is the name for
 * screen readers, because the orb was always aria-hidden and the visible name
 * was the turn's only speaker attribution.
 */
describe('PhilAssistantMessageHeader', () => {
  it('names the speaker for screen readers only', () => {
    render(<PhilAssistantMessageHeader />);
    expect(screen.getByText('Phil')).toHaveClass('sr-only');
  });

  it('draws no orb, no visible row and no thinking timer', () => {
    const { container } = render(<PhilAssistantMessageHeader />);
    expect(container.children).toHaveLength(1);
    expect(container.querySelector('[aria-hidden]')).toBeNull();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent(/Thinking/);
  });
});
