import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilAskFirstCarouselFooter, PhilAskFirstCarouselHeader } from './PhilAskFirstChrome';
import type { PhilAskFirstQuestion } from './philAskFirstHelpers';

const QUESTIONS: PhilAskFirstQuestion[] = [
  {
    header: 'Event type',
    question: 'What type of event are you planning?',
    options: [{ label: 'Gala', description: 'Benefit dinner' }],
  },
  {
    header: 'Tickets',
    question: 'How should registration work?',
    options: [{ label: 'Free RSVP', description: 'No cost' }],
  },
];

describe('PhilAskFirstChrome', () => {
  it('renders step counter and supports clicking and keyboard navigation across step dots', () => {
    const onSelectStep = vi.fn();
    render(
      <PhilAskFirstCarouselHeader
        questions={QUESTIONS}
        activeIndex={0}
        disabled={false}
        isStepAnswered={(idx) => idx === 1}
        onSelectStep={onSelectStep}
      />,
    );

    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    fireEvent.click(tabs[1]);
    expect(onSelectStep).toHaveBeenCalledWith(1);

    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(onSelectStep).toHaveBeenCalledWith(1);
    fireEvent.keyDown(tabs[0], { key: 'ArrowLeft' });
    expect(onSelectStep).toHaveBeenCalledWith(1);
    fireEvent.keyDown(tabs[0], { key: 'End' });
    expect(onSelectStep).toHaveBeenCalledWith(1);
    fireEvent.keyDown(tabs[1], { key: 'Home' });
    expect(onSelectStep).toHaveBeenCalledWith(0);
  });

  it('gates Back, Next, and Send answers buttons appropriately', () => {
    const onBack = vi.fn();
    const onNext = vi.fn();
    const onSubmit = vi.fn();
    const { rerender } = render(
      <PhilAskFirstCarouselFooter
        activeIndex={0}
        total={2}
        answeredCount={0}
        disabled={false}
        onBack={onBack}
        onNext={onNext}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Send answers' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onNext).toHaveBeenCalledTimes(1);

    rerender(
      <PhilAskFirstCarouselFooter
        activeIndex={1}
        total={2}
        answeredCount={2}
        disabled={false}
        onBack={onBack}
        onNext={onNext}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
