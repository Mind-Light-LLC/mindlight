import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import PhilAnswerPreviewPage from './PhilAnswerPreviewPage';
import { PHIL_ANSWER_STATES, parsePhilAnswerState } from './philAnswerPreviewFixtures';

const at = (state: string) => window.history.replaceState(null, '', `/?state=${state}`);

afterEach(() => window.history.replaceState(null, '', '/'));

describe('PhilAnswerPreviewPage', () => {
  it('falls back to the figure answer for an unknown state', () => {
    expect(parsePhilAnswerState('nope')).toBe('figure');
    expect(parsePhilAnswerState(null)).toBe('figure');
  });

  it.each(PHIL_ANSWER_STATES)('renders the %s answer through the real message body', (state) => {
    at(state);
    render(<PhilAnswerPreviewPage />);
    expect(screen.getByTestId('phil-answer-preview')).toHaveAttribute('data-state', state);
    expect(screen.getByTestId('phil-answer')).toBeInTheDocument();
    // Completed answers show zero internal thinking or "Thought for" fold lines.
    expect(screen.queryByTestId('phil-answer-working-done')).toBeNull();
    expect(screen.queryByTestId('phil-typing-indicator')).toBeNull();
  });

  it('keeps the figure answer to one figure', () => {
    at('figure');
    render(<PhilAnswerPreviewPage />);
    expect(screen.getAllByTestId('phil-block-metric')).toHaveLength(1);
    expect(screen.getByText('8.4 months')).toBeInTheDocument();
  });

  it('says it does not know rather than guessing', () => {
    at('unknown');
    render(<PhilAnswerPreviewPage />);
    expect(screen.getByText(/I don’t know\./)).toBeInTheDocument();
  });

  it('stages the drafted letters behind Approve', async () => {
    at('draft');
    render(<PhilAnswerPreviewPage />);
    expect(await screen.findByTestId('finances-approval')).toBeInTheDocument();
    expect(screen.getByTestId('finances-approval-eyebrow')).toHaveTextContent(
      'Staged · needs your yes',
    );
  });
});
