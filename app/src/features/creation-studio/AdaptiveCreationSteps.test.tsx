import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdaptiveIntentPanel } from './AdaptiveCreationSteps';

describe('AdaptiveIntentPanel', () => {
  it('renders domain choices, handles selection, and triggers Phil drafting', () => {
    const onSelectChoice = vi.fn();
    const onDraftWithPhil = vi.fn();

    render(
      <AdaptiveIntentPanel
        domain="event"
        accent="#2563eb"
        orgName="Harvest Table"
        selectedChoiceId="fundraiser"
        onSelectChoice={onSelectChoice}
        onDraftWithPhil={onDraftWithPhil}
      />,
    );

    expect(screen.getByText(/What kind of event are you setting up/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('adaptive-choice-event-community'));
    expect(onSelectChoice).toHaveBeenCalledWith('community');

    fireEvent.click(screen.getByTestId('adaptive-draft-event'));
    expect(onDraftWithPhil).toHaveBeenCalledTimes(1);
  });

  it('renders drafting state and provenance banner', () => {
    const { rerender } = render(
      <AdaptiveIntentPanel
        domain="donor_email"
        accent="#db2777"
        selectedChoiceId="appeal"
        onSelectChoice={vi.fn()}
        drafting
      />,
    );
    expect(screen.getByTestId('adaptive-drafting-donor_email')).toBeInTheDocument();

    rerender(
      <AdaptiveIntentPanel
        domain="donor_email"
        accent="#db2777"
        selectedChoiceId="appeal"
        onSelectChoice={vi.fn()}
        provenance="Drafted by Phil for Harvest Table"
      />,
    );
    expect(screen.getByTestId('adaptive-provenance-donor_email')).toBeInTheDocument();
  });
});
