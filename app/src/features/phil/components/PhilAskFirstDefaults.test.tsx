import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PhilAskFirstDefaults, countUsualToFill, fillUsualAnswers } from './PhilAskFirstDefaults';
import type { PhilAskFirstQuestion } from './philAskFirstHelpers';

const QUESTIONS: PhilAskFirstQuestion[] = [
  {
    header: 'Kind',
    question: 'What kind of event is it?',
    options: [{ label: 'Donor appreciation' }, { label: 'Food distribution' }],
  },
  {
    header: 'Start',
    question: 'What time should it start?',
    recommended: 0,
    options: [{ label: '10:00 AM brunch' }, { label: '7:00 PM dinner' }],
  },
  {
    header: 'Place',
    question: 'Where will it be?',
    recommended: 1,
    options: [{ label: 'Community room' }, { label: 'Harbor Point Hall' }],
  },
  {
    header: 'Guests',
    question: 'How many guests?',
    recommended: 9,
    options: [{ label: 'Under 30' }, { label: '30 to 60' }],
  },
];

describe('fillUsualAnswers', () => {
  it('fills every unanswered question that has a usual and leaves the rest alone', () => {
    expect(fillUsualAnswers(QUESTIONS, {}, {})).toEqual({
      1: ['10:00 AM brunch'],
      2: ['Harbor Point Hall'],
    });
  });

  it('never overwrites a picked or typed answer', () => {
    const next = fillUsualAnswers(QUESTIONS, { 1: ['7:00 PM dinner'] }, { 2: 'The library' });
    expect(next).toEqual({ 1: ['7:00 PM dinner'] });
  });

  it('does not mutate the selections it was given', () => {
    const selected = { 0: ['Donor appreciation'] };
    fillUsualAnswers(QUESTIONS, selected, {});
    expect(selected).toEqual({ 0: ['Donor appreciation'] });
  });

  it('treats a whitespace-only typed answer as unanswered', () => {
    expect(fillUsualAnswers(QUESTIONS, {}, { 1: '   ' })[1]).toEqual(['10:00 AM brunch']);
  });
});

describe('countUsualToFill', () => {
  it('counts only unanswered questions with an in-range usual', () => {
    expect(countUsualToFill(QUESTIONS, {}, {})).toBe(2);
    expect(countUsualToFill(QUESTIONS, { 1: ['7:00 PM dinner'] }, {})).toBe(1);
    expect(countUsualToFill(QUESTIONS, { 1: ['x'] }, { 2: 'y' })).toBe(0);
  });
});

describe('PhilAskFirstDefaults', () => {
  function renderDefaults(selectedByIdx: Record<number, string[]> = {}, disabled = false) {
    const onFill = vi.fn();
    render(
      <PhilAskFirstDefaults
        questions={QUESTIONS}
        selectedByIdx={selectedByIdx}
        customByIdx={{}}
        disabled={disabled}
        onFill={onFill}
      />,
    );
    return onFill;
  }

  it('hands back the filled selections and says how many it fills', () => {
    const onFill = renderDefaults({ 0: ['Donor appreciation'] });
    expect(screen.getByText(/Fills 2 answers\. You can change them before sending\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use my usual for the rest' }));
    expect(onFill).toHaveBeenCalledWith({
      0: ['Donor appreciation'],
      1: ['10:00 AM brunch'],
      2: ['Harbor Point Hall'],
    });
  });

  it('uses the singular when one answer is left to fill', () => {
    renderDefaults({ 1: ['7:00 PM dinner'] });
    expect(screen.getByText(/Fills 1 answer\./)).toBeTruthy();
  });

  it('renders nothing once no question has a usual left to fill', () => {
    renderDefaults({ 1: ['7:00 PM dinner'], 2: ['Community room'] });
    expect(screen.queryByRole('button', { name: /use my usual/i })).toBeNull();
  });

  it('does not fill while Phil is still working', () => {
    const onFill = renderDefaults({}, true);
    const button = screen.getByRole('button', { name: 'Use my usual for the rest' });
    expect(button).toHaveProperty('disabled', true);
    fireEvent.click(button);
    expect(onFill).not.toHaveBeenCalled();
  });
});
