import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { PhilV3CreationDraft } from '@/types/philV3Envelope';
import { PhilAskFirst, type PhilAskFirstQuestion } from './PhilAskFirst';
import { PhilComposerPrompts } from './PhilFollowUpChips';

const mockMessages = vi.hoisted(() => ({ current: [] as unknown[] }));
vi.mock('../contexts/PhilStateContext', () => ({
  usePhilMessages: () => mockMessages.current,
}));

/** Thread 2 of the mockup: Phil asks up to six questions before creating an event. */
const SIX_QUESTIONS: PhilAskFirstQuestion[] = [
  {
    header: 'Kind',
    question: 'What kind of event is it?',
    fieldKey: 'kind',
    options: [{ label: 'Donor appreciation' }, { label: 'Community food distribution' }],
  },
  {
    header: 'Date',
    question: 'Do you have a date in mind?',
    fieldKey: 'date',
    options: [{ label: 'I have a date and time' }, { label: 'Still deciding' }],
  },
  {
    header: 'Start',
    question: 'What time should it start?',
    why: 'Your last two donor events started at 10 AM and filled 80% of seats.',
    recommended: 0,
    fieldKey: 'start',
    options: [{ label: '10:00 AM brunch' }, { label: '12:00 PM lunch' }],
  },
  {
    header: 'Place',
    question: 'Where will it be?',
    why: 'Harbor Point fits 120 and you used it last spring.',
    recommended: 1,
    fieldKey: 'place',
    options: [{ label: 'Our community room (40 seats)' }, { label: 'Harbor Point Hall' }],
  },
  {
    header: 'Guests',
    question: 'How many guests?',
    fieldKey: 'guests',
    options: [{ label: 'Under 30' }, { label: '30 to 60' }],
  },
  {
    header: 'Invite',
    question: 'Who should get the invite?',
    options: [{ label: 'Donors who gave in 2026' }, { label: 'Major donors only' }],
  },
];

const DRAFT: PhilV3CreationDraft = {
  capability: 'event-create',
  title: 'Donor Appreciation Brunch',
  fields: [
    { key: 'kind', label: 'Kind', state: 'empty' },
    { key: 'start', label: 'Start time', state: 'empty' },
    { key: 'place', label: 'Place', state: 'empty' },
    {
      key: 'budget',
      label: 'Budget',
      value: '$1,850',
      state: 'suggested',
      source: 'last year',
    },
  ],
};

function renderAsk(
  questions: PhilAskFirstQuestion[],
  extra: { creationDraft?: PhilV3CreationDraft | null } = {},
) {
  const onExecute = vi.fn();
  const view = render(
    <PhilAskFirst
      questions={questions}
      domainRoom="events"
      onExecuteUiAction={onExecute}
      {...extra}
    />,
  );
  return { onExecute, ...view };
}

const sentPrompt = (onExecute: ReturnType<typeof vi.fn>) =>
  (onExecute.mock.calls[0]?.[0] as { prompt?: string } | undefined)?.prompt;

describe('PhilAskFirst v2: one question', () => {
  const ONE: PhilAskFirstQuestion[] = [SIX_QUESTIONS[2] as PhilAskFirstQuestion];

  it('shows the why line and a Suggested tag on the recommended option only', () => {
    renderAsk(ONE);
    expect(screen.getByText(/last two donor events started at 10 AM/)).toBeInTheDocument();
    const group = screen.getByRole('group', { name: 'What time should it start?' });
    const [first, second] = within(group).getAllByRole('button');
    expect(within(first as HTMLElement).getByText('Suggested')).toBeInTheDocument();
    expect(within(second as HTMLElement).queryByText('Suggested')).toBeNull();
  });

  it('keeps one-tap submit and offers no "Use my usual" for a single question', () => {
    const { onExecute } = renderAsk(ONE);
    expect(screen.queryByRole('button', { name: /use my usual/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /12:00 PM lunch/ }));
    expect(sentPrompt(onExecute)).toBe('Start: 12:00 PM lunch');
  });

  it('marks the field being asked on the draft card', () => {
    renderAsk(ONE, { creationDraft: DRAFT });
    expect(
      within(screen.getByTestId('phil-draft-field-start')).getByText('Asking now'),
    ).toBeInTheDocument();
  });
});

describe('PhilAskFirst v2: six questions', () => {
  it('steps through all six and sends every answer', () => {
    const { onExecute } = renderAsk(SIX_QUESTIONS);
    expect(screen.getByText('1 of 6')).toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(6);
    for (let step = 0; step < 6; step += 1) {
      const group = screen.getByRole('group');
      fireEvent.click(within(group).getAllByRole('button')[0] as HTMLElement);
    }
    expect(onExecute).toHaveBeenCalledTimes(1);
    expect(sentPrompt(onExecute)?.split('\n')).toHaveLength(6);
  });

  it('shows the why line only on questions that carry one', () => {
    renderAsk(SIX_QUESTIONS);
    expect(screen.queryByText(/last two donor events/)).toBeNull();
    fireEvent.click(screen.getAllByRole('tab')[2] as HTMLElement);
    expect(screen.getByText(/last two donor events/)).toBeInTheDocument();
  });

  it('ignores a recommended index that names no option', () => {
    const broken: PhilAskFirstQuestion[] = [
      { ...(SIX_QUESTIONS[0] as PhilAskFirstQuestion), recommended: 7 },
      SIX_QUESTIONS[1] as PhilAskFirstQuestion,
    ];
    renderAsk(broken);
    expect(screen.queryByText('Suggested')).toBeNull();
    expect(screen.queryByRole('button', { name: /use my usual/i })).toBeNull();
  });
});

describe('PhilAskFirst v2: Use my usual', () => {
  it('fills only the questions that have a usual answer and sends nothing', () => {
    const { onExecute } = renderAsk(SIX_QUESTIONS);
    expect(screen.getByText(/Fills 2 answers/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /use my usual for the rest/i }));
    expect(onExecute).not.toHaveBeenCalled();
    // Nothing left with a usual, so the button goes away.
    expect(screen.queryByRole('button', { name: /use my usual/i })).toBeNull();
    // The carousel stays on the first question that still needs the person.
    expect(screen.getByText('1 of 6')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(sentPrompt(onExecute)).toBe('Start: 10:00 AM brunch\nPlace: Harbor Point Hall');
  });

  it('never overwrites an answer the person already gave, and stays editable', () => {
    const { onExecute } = renderAsk(SIX_QUESTIONS);
    fireEvent.click(screen.getAllByRole('tab')[2] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: /12:00 PM lunch/ }));
    expect(screen.getByText(/Fills 1 answer\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /use my usual/i }));
    fireEvent.click(screen.getAllByRole('tab')[3] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: /Our community room/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(sentPrompt(onExecute)).toBe(
      'Start: 12:00 PM lunch\nPlace: Our community room (40 seats)',
    );
  });

  it('is hidden when no question has a usual answer', () => {
    renderAsk(SIX_QUESTIONS.map(({ recommended: _r, ...rest }) => rest));
    expect(screen.queryByRole('button', { name: /use my usual/i })).toBeNull();
  });
});

describe('PhilAskFirst v2: live draft card', () => {
  it('fills in as answers come back', () => {
    renderAsk(SIX_QUESTIONS, { creationDraft: DRAFT });
    const card = screen.getByTestId('phil-creation-draft');
    expect(within(card).getByText('Donor Appreciation Brunch')).toBeInTheDocument();
    expect(within(card).getByText('0 of 4 filled')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('phil-draft-field-kind')).getByText('Asking now'),
    ).toBeInTheDocument();
    const budget = screen.getByTestId('phil-draft-field-budget');
    expect(within(budget).getByText('$1,850')).toBeInTheDocument();
    expect(within(budget).getByText('Suggested')).toBeInTheDocument();
    expect(within(budget).getByText('from last year')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Donor appreciation/ }));
    expect(
      within(screen.getByTestId('phil-draft-field-kind')).getByText('Donor appreciation'),
    ).toBeInTheDocument();
    expect(within(card).getByText('1 of 4 filled')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /use my usual/i }));
    expect(
      within(screen.getByTestId('phil-draft-field-start')).getByText('10:00 AM brunch'),
    ).toBeInTheDocument();
    expect(within(card).getByText('3 of 4 filled')).toBeInTheDocument();
  });

  it('renders no draft card without a creation draft', () => {
    renderAsk(SIX_QUESTIONS);
    expect(screen.queryByTestId('phil-creation-draft')).toBeNull();
  });
});

describe('PhilComposerPrompts: creation draft wiring', () => {
  const renderPrompts = () =>
    render(
      <PhilComposerPrompts
        questions={SIX_QUESTIONS}
        readOnly={false}
        disabled={false}
        composerRef={React.createRef<HTMLTextAreaElement>()}
        onExecuteUiAction={vi.fn()}
      />,
    );

  it('shows the draft carried by the latest assistant message', () => {
    mockMessages.current = [
      { role: 'user', content: 'can you help me create an event?' },
      { role: 'assistant', content: '', clarifyQuestions: SIX_QUESTIONS, creationDraft: DRAFT },
    ];
    renderPrompts();
    expect(screen.getByTestId('phil-creation-draft')).toBeInTheDocument();
  });

  it('shows no draft when the latest message carries none or a malformed one', () => {
    mockMessages.current = [{ role: 'assistant', content: '', creationDraft: { title: 'x' } }];
    renderPrompts();
    expect(screen.getByTestId('phil-ask-first')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-creation-draft')).toBeNull();
  });
});
