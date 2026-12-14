import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import NotRelevantMenu from './NotRelevantMenu';
import { DISMISSAL_REASONS } from './discoveryFeedbackModel';

const props = {
  title: 'Neighborhood Arts Partnership Fund',
  onChoose: vi.fn(),
  onCancel: vi.fn(),
};

describe('NotRelevantMenu', () => {
  it('offers every controlled reason, never a bare thumbs-down', () => {
    render(<NotRelevantMenu {...props} />);
    for (const spec of DISMISSAL_REASONS) {
      expect(screen.getByTestId(`dismiss-reason-${spec.reason}`)).toBeInTheDocument();
    }
    expect(screen.getAllByRole('button')).toHaveLength(DISMISSAL_REASONS.length + 1);
  });

  it('states the consequence of each choice so the pick is informed', () => {
    render(<NotRelevantMenu {...props} />);
    expect(
      screen.getByText(
        'Corrects the screen. We re-check the funder page and fix what we read wrong.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Tunes what we show you. Never treated as a disqualifier.'),
    ).toBeInTheDocument();
  });

  it('raises the chosen reason', () => {
    const onChoose = vi.fn();
    render(<NotRelevantMenu {...props} onChoose={onChoose} />);
    fireEvent.click(screen.getByTestId('dismiss-reason-not_eligible'));
    expect(onChoose).toHaveBeenCalledWith('not_eligible');
  });

  it('raises each distinct reason distinctly, so they are never collapsed', () => {
    const onChoose = vi.fn();
    render(<NotRelevantMenu {...props} onChoose={onChoose} />);
    fireEvent.click(screen.getByTestId('dismiss-reason-wrong_focus'));
    fireEvent.click(screen.getByTestId('dismiss-reason-not_now'));
    fireEvent.click(screen.getByTestId('dismiss-reason-already_have'));
    expect(onChoose.mock.calls.map((call) => call[0])).toEqual([
      'wrong_focus',
      'not_now',
      'already_have',
    ]);
  });

  it('names what is being dismissed', () => {
    render(<NotRelevantMenu {...props} />);
    expect(
      screen.getByRole('group', {
        name: 'Why is Neighborhood Arts Partnership Fund not relevant?',
      }),
    ).toBeInTheDocument();
  });

  it('can be cancelled by button and by Escape', () => {
    const onCancel = vi.fn();
    render(<NotRelevantMenu {...props} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId('dismiss-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('disables the options while a write is in flight', () => {
    const onChoose = vi.fn();
    render(<NotRelevantMenu {...props} onChoose={onChoose} busy />);
    const button = screen.getByTestId('dismiss-reason-not_eligible');
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('moves focus into the menu so a keyboard user is not stranded', () => {
    render(<NotRelevantMenu {...props} />);
    expect(document.activeElement).toBe(screen.getByTestId('dismiss-reason-not_eligible'));
  });
});
