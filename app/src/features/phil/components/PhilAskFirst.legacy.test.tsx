import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { PhilAskFirst } from './PhilAskFirst';
import type { PhilAskFirstQuestion } from './philAskFirstHelpers';

/**
 * Ask-first v2 ships live but inert: a turn with no `why`, `recommended`,
 * `fieldKey` or creation draft must render exactly what it rendered before v2.
 * The markup below was recorded from the pre-v2 component on origin/main
 * 5ed080f33 (one tag per line) and is asserted against the current one.
 */
const CHANNEL: PhilAskFirstQuestion = {
  header: 'Channel',
  question: 'How should it go out?',
  options: [{ label: 'Email', description: '212 donors' }, { label: 'SMS' }],
};
const TIMING: PhilAskFirstQuestion = {
  header: 'Timing',
  question: 'When should we send it?',
  options: [{ label: 'Today' }, { label: 'Next Monday' }],
};

const MAIN_SINGLE = [
  '<div class="_askFirst_d1c9ed" style="--phil-ask-accent: #db2777; --phil-ask-accent-soft: rgba(219, 39, 119, 0.14);" data-testid="phil-ask-first">',
  '<div class="_questionBlock_d1c9ed">',
  '<div class="_questionHeaderRow_d1c9ed">',
  '<p class="_question_d1c9ed">How should it go out?',
  '</p>',
  '</div>',
  '<div role="group" aria-label="How should it go out?" class="_options_d1c9ed">',
  '<button type="button" class="_option_d1c9ed " aria-keyshortcuts="1">',
  '<span class="_key_d1c9ed " aria-hidden="true">1',
  '</span>',
  '<span class="_label_d1c9ed">Email',
  '</span>',
  '<span class="_detail_d1c9ed">212 donors',
  '</span>',
  '</button>',
  '<button type="button" class="_option_d1c9ed " aria-keyshortcuts="2">',
  '<span class="_key_d1c9ed " aria-hidden="true">2',
  '</span>',
  '<span class="_label_d1c9ed">SMS',
  '</span>',
  '</button>',
  '</div>',
  '<div class="_customRow_d1c9ed">',
  '<input type="text" class="_customInput_d1c9ed" placeholder="Other / Type your own answer" aria-label="Custom answer for How should it go out?" value="">',
  '<button type="button" class="_customSendButton_d1c9ed" disabled="">Send',
  '</button>',
  '</div>',
  '</div>',
  '<p class="_hint_d1c9ed">Tap one, press 1 or 2, or type your own answer. Phil continues as soon as you pick.',
  '</p>',
  '</div>',
].join('');

const MAIN_CAROUSEL = [
  '<div class="_askFirst_d1c9ed" style="--phil-ask-accent: #db2777; --phil-ask-accent-soft: rgba(219, 39, 119, 0.14);" data-testid="phil-ask-first">',
  '<div class="_carouselHeader_d1c9ed">',
  '<span class="_stepCounter_d1c9ed" aria-live="polite">1 of 2',
  '</span>',
  '<div class="_stepDots_d1c9ed" role="tablist" aria-label="Clarifying questions">',
  '<button type="button" role="tab" aria-selected="true" aria-label="Question 1 of 2: How should it go out?" tabindex="0" class="_stepDotButton_d1c9ed">',
  '<span class="_stepDotPip_d1c9ed _stepDotActive_d1c9ed" aria-hidden="true">',
  '</span>',
  '</button>',
  '<button type="button" role="tab" aria-selected="false" aria-label="Question 2 of 2: When should we send it?" tabindex="-1" class="_stepDotButton_d1c9ed">',
  '<span class="_stepDotPip_d1c9ed " aria-hidden="true">',
  '</span>',
  '</button>',
  '</div>',
  '</div>',
  '<div class="_questionBlock_d1c9ed" role="tabpanel">',
  '<div class="_questionHeaderRow_d1c9ed">',
  '<p class="_question_d1c9ed">How should it go out?',
  '</p>',
  '</div>',
  '<div role="group" aria-label="How should it go out?" class="_options_d1c9ed">',
  '<button type="button" class="_option_d1c9ed " aria-pressed="false" aria-keyshortcuts="1">',
  '<span class="_key_d1c9ed " aria-hidden="true">1',
  '</span>',
  '<span class="_label_d1c9ed">Email',
  '</span>',
  '<span class="_detail_d1c9ed">212 donors',
  '</span>',
  '</button>',
  '<button type="button" class="_option_d1c9ed " aria-pressed="false" aria-keyshortcuts="2">',
  '<span class="_key_d1c9ed " aria-hidden="true">2',
  '</span>',
  '<span class="_label_d1c9ed">SMS',
  '</span>',
  '</button>',
  '</div>',
  '<div class="_customRow_d1c9ed">',
  '<input type="text" class="_customInput_d1c9ed" placeholder="Other / Type your own..." aria-label="Custom answer for How should it go out?" value="">',
  '</div>',
  '</div>',
  '<div class="_carouselFooter_d1c9ed">',
  '<div class="_navControls_d1c9ed">',
  '<button type="button" class="_navButton_d1c9ed" disabled="">',
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-left" aria-hidden="true">',
  '<path d="m15 18-6-6 6-6">',
  '</path>',
  '</svg>',
  '<span>Back',
  '</span>',
  '</button>',
  '<button type="button" class="_navButton_d1c9ed">',
  '<span>Next',
  '</span>',
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-right" aria-hidden="true">',
  '<path d="m9 18 6-6-6-6">',
  '</path>',
  '</svg>',
  '</button>',
  '</div>',
  '<button type="button" class="_submitBatchButton_d1c9ed" disabled="">Send answers',
  '</button>',
  '</div>',
  '</div>',
].join('');

describe('PhilAskFirst without v2 fields', () => {
  it('renders a single question exactly as main did', () => {
    const { container } = render(
      <PhilAskFirst questions={[CHANNEL]} domainRoom="donors" onExecuteUiAction={vi.fn()} />,
    );
    expect(container.innerHTML).toBe(MAIN_SINGLE);
  });

  it('renders a two-question carousel exactly as main did', () => {
    const { container } = render(
      <PhilAskFirst
        questions={[CHANNEL, TIMING]}
        domainRoom="donors"
        onExecuteUiAction={vi.fn()}
        creationDraft={null}
      />,
    );
    expect(container.innerHTML).toBe(MAIN_CAROUSEL);
  });
});
