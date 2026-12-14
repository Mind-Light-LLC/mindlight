import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { workspaceAccent } from '@styles/palette';
import { PhilAskFirst, type PhilAskFirstQuestion } from './PhilAskFirst';

const LISTS: PhilAskFirstQuestion = {
  header: 'List',
  question: 'Which one should get the thank-you?',
  options: [
    { label: 'Everyone who gave to the drive', description: '41 donors' },
    { label: 'First-time donors only', description: '12 donors' },
    { label: 'Gifts of $250 or more', description: '9 donors' },
  ],
};

const BATCH_QUESTIONS: PhilAskFirstQuestion[] = [
  {
    header: 'Audience',
    question: 'Who should receive this update?',
    multiSelect: true,
    options: [
      { label: 'Board members', description: '11 people' },
      { label: 'Major donors', description: '24 people' },
    ],
  },
  {
    header: 'Channel',
    question: 'How should it go out?',
    options: [{ label: 'Email' }, { label: 'SMS' }],
  },
  {
    header: 'Timing',
    question: 'When should we send it?',
    options: [{ label: 'Today' }, { label: 'Next Monday' }],
  },
];

const TWO_SINGLE_QUESTIONS: PhilAskFirstQuestion[] = [
  {
    header: 'Channel',
    question: 'How should it go out?',
    options: [{ label: 'Email' }, { label: 'SMS' }],
  },
  {
    header: 'Timing',
    question: 'When should we send it?',
    options: [{ label: 'Today' }, { label: 'Next Monday' }],
  },
];

const THREE_SINGLE_QUESTIONS: PhilAskFirstQuestion[] = [
  {
    header: 'Audience',
    question: 'Who should receive this update?',
    options: [{ label: 'Board members' }, { label: 'Major donors' }],
  },
  ...TWO_SINGLE_QUESTIONS,
];

function Harness({
  question = LISTS,
  questions,
  domainRoom,
  disabled = false,
  onExecuteUiAction = vi.fn(),
  composerValue = '',
}: {
  question?: PhilAskFirstQuestion;
  questions?: ReadonlyArray<PhilAskFirstQuestion>;
  domainRoom?: string | null;
  disabled?: boolean;
  onExecuteUiAction?: ReturnType<typeof vi.fn>;
  composerValue?: string;
}) {
  const composerRef = React.useRef<HTMLTextAreaElement | null>(null);
  return (
    <>
      <PhilAskFirst
        question={questions ? undefined : question}
        questions={questions}
        domainRoom={domainRoom}
        disabled={disabled}
        composerRef={composerRef}
        onExecuteUiAction={onExecuteUiAction}
      />
      <textarea aria-label="Message Phil" ref={composerRef} defaultValue={composerValue} />
      <input aria-label="Some other field" />
    </>
  );
}

const sent = (fn: ReturnType<typeof vi.fn>) =>
  fn.mock.calls.map(([action]) => (action as { prompt: string }).prompt);

describe('PhilAskFirst', () => {
  it('asks a single question in plain prose with numbered answers and no stepper', () => {
    render(<Harness />);
    expect(screen.getByText('Which one should get the thank-you?')).toBeInTheDocument();
    const group = screen.getByRole('group', { name: 'Which one should get the thank-you?' });
    const answers = within(group).getAllByRole('button');
    expect(answers.map((b) => b.getAttribute('aria-keyshortcuts'))).toEqual(['1', '2', '3']);
    expect(answers[1]).toHaveTextContent('First-time donors only');
    expect(answers[1]).toHaveTextContent('12 donors');
    expect(
      screen.getByText(
        'Tap one, press 1 to 3, or type your own answer. Phil continues as soon as you pick.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.queryByText('List')).toBeNull();
  });

  it('sends a tapped answer at once in single-question mode and goes away', () => {
    const onExecuteUiAction = vi.fn();
    render(<Harness onExecuteUiAction={onExecuteUiAction} />);
    fireEvent.click(screen.getByRole('button', { name: /First-time donors only/ }));
    expect(onExecuteUiAction).toHaveBeenCalledTimes(1);
    expect(onExecuteUiAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'seed_followup',
        prompt: 'List: First-time donors only',
        submit: true,
      }),
    );
    expect(screen.queryByTestId('phil-ask-first')).toBeNull();
  });

  it('supports inline custom text answer in single-question mode without firing number shortcuts', () => {
    const onExecuteUiAction = vi.fn();
    render(<Harness onExecuteUiAction={onExecuteUiAction} />);
    const input = screen.getByRole('textbox', {
      name: 'Custom answer for Which one should get the thank-you?',
    });
    const sendBtn = screen.getByRole('button', { name: 'Send' });
    expect(sendBtn).toBeDisabled();

    fireEvent.keyDown(input, { key: '1' });
    expect(onExecuteUiAction).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '125 recurring donors' } });
    expect(sendBtn).toBeEnabled();
    fireEvent.click(sendBtn);

    expect(sent(onExecuteUiAction)).toEqual(['List: 125 recurring donors']);
    expect(screen.queryByTestId('phil-ask-first')).toBeNull();
  });

  it('picks an answer with its number key from the page or an empty composer', () => {
    const fromPage = vi.fn();
    const { unmount } = render(<Harness onExecuteUiAction={fromPage} />);
    fireEvent.keyDown(document.body, { key: '3' });
    expect(sent(fromPage)).toEqual(['List: Gifts of $250 or more']);
    unmount();

    const fromComposer = vi.fn();
    render(<Harness onExecuteUiAction={fromComposer} />);
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Message Phil' }), { key: '1' });
    expect(sent(fromComposer)).toEqual(['List: Everyone who gave to the drive']);
  });

  it('leaves a number typed into a composer with text, or any other field, as a number', () => {
    const onExecuteUiAction = vi.fn();
    const { unmount } = render(
      <Harness onExecuteUiAction={onExecuteUiAction} composerValue="Only the" />,
    );
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Message Phil' }), { key: '2' });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Some other field' }), { key: '2' });
    expect(onExecuteUiAction).not.toHaveBeenCalled();
    unmount();

    render(<Harness onExecuteUiAction={onExecuteUiAction} />);
    fireEvent.keyDown(document.body, { key: '4' });
    fireEvent.keyDown(document.body, { key: '1', metaKey: true });
    fireEvent.keyDown(document.body, { key: '1', ctrlKey: true });
    expect(onExecuteUiAction).not.toHaveBeenCalled();
    expect(screen.getByTestId('phil-ask-first')).toBeInTheDocument();
  });

  it('waits while Phil is still working: answers are disabled and keys do nothing', () => {
    const onExecuteUiAction = vi.fn();
    render(<Harness onExecuteUiAction={onExecuteUiAction} disabled />);
    const first = screen.getByRole('button', { name: /Everyone who gave/ });
    expect(first).toBeDisabled();
    fireEvent.click(first);
    fireEvent.keyDown(document.body, { key: '1' });
    expect(onExecuteUiAction).not.toHaveBeenCalled();
  });

  it('numbers every answer the runtime sends, so none is dropped', () => {
    render(
      <Harness
        question={{
          header: 'Program',
          question: 'Which program gets the award?',
          options: [
            { label: 'Youth Mentorship' },
            { label: 'Coastal Resilience' },
            { label: 'Food Pantry' },
            { label: 'Winter Coat Drive' },
          ],
        }}
      />,
    );
    const group = screen.getByRole('group', { name: 'Which program gets the award?' });
    expect(within(group).getAllByRole('button')).toHaveLength(4);
    expect(screen.getByText(/press 1 to 4/)).toBeInTheDocument();
  });

  it('says how to answer a two-answer question and an open one', () => {
    const { unmount } = render(
      <Harness
        question={{
          header: 'Channel',
          question: 'How should it go out?',
          options: [{ label: 'Text message' }, { label: 'Email' }],
        }}
      />,
    );
    expect(screen.getByText(/press 1 or 2,/)).toBeInTheDocument();
    unmount();

    render(<Harness question={{ header: 'Tone', question: 'What tone?', options: [] }} />);
    expect(screen.queryByRole('group')).toBeNull();
    expect(
      screen.getByText('Type your answer above or below. Phil continues as soon as you send it.'),
    ).toBeInTheDocument();
  });

  it('renders multi-question turns as a 1-question stepped carousel with step dots and Back/Next', () => {
    const onExecuteUiAction = vi.fn();
    render(<Harness questions={BATCH_QUESTIONS} onExecuteUiAction={onExecuteUiAction} />);

    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Who should receive this update?')).toBeInTheDocument();
    expect(screen.queryByText('How should it go out?')).toBeNull();
    expect(screen.queryByText('When should we send it?')).toBeNull();

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    const backBtn = screen.getByRole('button', { name: 'Back' });
    const nextBtn = screen.getByRole('button', { name: 'Next' });
    const submitBtn = screen.getByRole('button', { name: 'Send answers' });
    expect(backBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();
    expect(submitBtn).toBeDisabled();

    // Multi-select step stays on step 1 so multiple options can be toggled
    fireEvent.click(screen.getByRole('button', { name: /Board members/ }));
    fireEvent.click(screen.getByRole('button', { name: /Major donors/ }));
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    expect(submitBtn).toBeEnabled();
    expect(onExecuteUiAction).not.toHaveBeenCalled();

    // Advance via Next to step 2
    fireEvent.click(nextBtn);
    expect(screen.getByText('2 of 3')).toBeInTheDocument();
    expect(screen.getByText('How should it go out?')).toBeInTheDocument();
    expect(screen.queryByText('Who should receive this update?')).toBeNull();
    expect(backBtn).toBeEnabled();

    const channelCustom = screen.getByRole('textbox', {
      name: 'Custom answer for How should it go out?',
    });
    fireEvent.change(channelCustom, { target: { value: 'Direct mail' } });

    fireEvent.click(submitBtn);
    expect(onExecuteUiAction).toHaveBeenCalledTimes(1);
    expect(sent(onExecuteUiAction)).toEqual([
      'Audience: Board members, Major donors\nChannel: Direct mail',
    ]);
    expect(screen.queryByTestId('phil-ask-first')).toBeNull();
  });

  it('auto-advances on option click and submits cleanly when the final question completes all answers', () => {
    const onExecuteUiAction = vi.fn();
    render(<Harness questions={TWO_SINGLE_QUESTIONS} onExecuteUiAction={onExecuteUiAction} />);

    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Email/ }));

    expect(onExecuteUiAction).not.toHaveBeenCalled();
    expect(screen.getByText('2 of 2')).toBeInTheDocument();
    expect(screen.getByText('When should we send it?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next Monday/ }));
    expect(onExecuteUiAction).toHaveBeenCalledTimes(1);
    expect(sent(onExecuteUiAction)).toEqual(['Channel: Email\nTiming: Next Monday']);
    expect(screen.queryByTestId('phil-ask-first')).toBeNull();
  });

  it('wraps to skipped unanswered questions, supports step dots, keyboard arrows, and number keys', () => {
    const onExecuteUiAction = vi.fn();
    render(<Harness questions={THREE_SINGLE_QUESTIONS} onExecuteUiAction={onExecuteUiAction} />);

    // Skip Q1 -> Q2
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('2 of 3')).toBeInTheDocument();

    // Answer Q2 -> auto-advances to Q3
    fireEvent.click(screen.getByRole('button', { name: /SMS/ }));
    expect(screen.getByText('3 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

    // Answer Q3 -> wraps around to unanswered Q1 instead of submitting early
    fireEvent.click(screen.getByRole('button', { name: /Today/ }));
    expect(onExecuteUiAction).not.toHaveBeenCalled();
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Who should receive this update?')).toBeInTheDocument();

    // Click step dot 2 to inspect preserved selection, then ArrowLeft back to step 1
    const tabs = screen.getAllByRole('tab');
    fireEvent.click(tabs[1]);
    expect(screen.getByText('2 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /SMS/ })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.keyDown(tabs[1], { key: 'ArrowLeft' });
    expect(screen.getByText('1 of 3')).toBeInTheDocument();

    // Pick Q1 via number key -> completes all 3 and submits in original question order
    fireEvent.keyDown(document.body, { key: '1' });
    expect(sent(onExecuteUiAction)).toEqual([
      'Audience: Board members\nChannel: SMS\nTiming: Today',
    ]);
  });

  it('advances on Enter in custom input and submits once all questions are answered', () => {
    const onExecuteUiAction = vi.fn();
    render(<Harness questions={TWO_SINGLE_QUESTIONS} onExecuteUiAction={onExecuteUiAction} />);

    const firstCustom = screen.getByRole('textbox', {
      name: 'Custom answer for How should it go out?',
    });
    fireEvent.change(firstCustom, { target: { value: 'Postcards' } });
    fireEvent.keyDown(firstCustom, { key: 'Enter' });

    expect(onExecuteUiAction).not.toHaveBeenCalled();
    expect(screen.getByText('2 of 2')).toBeInTheDocument();

    const secondCustom = screen.getByRole('textbox', {
      name: 'Custom answer for When should we send it?',
    });
    fireEvent.change(secondCustom, { target: { value: 'Friday morning' } });
    fireEvent.keyDown(secondCustom, { key: 'Enter' });

    expect(sent(onExecuteUiAction)).toEqual(['Channel: Postcards\nTiming: Friday morning']);
  });

  it('allows multiSelect on a single question without carousel controls', () => {
    const onExecuteUiAction = vi.fn();
    render(
      <Harness
        questions={[
          {
            header: 'Programs',
            question: 'Which programs should be included?',
            multiSelect: true,
            options: [{ label: 'Youth Mentorship' }, { label: 'Food Pantry' }],
          },
        ]}
        onExecuteUiAction={onExecuteUiAction}
      />,
    );

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByText('Select any')).toBeInTheDocument();
    const youth = screen.getByRole('button', { name: /Youth Mentorship/ });
    const pantry = screen.getByRole('button', { name: /Food Pantry/ });
    fireEvent.click(youth);
    fireEvent.click(pantry);
    expect(youth).toHaveAttribute('aria-pressed', 'true');
    expect(pantry).toHaveAttribute('aria-pressed', 'true');
    expect(onExecuteUiAction).not.toHaveBeenCalled();

    fireEvent.click(pantry);
    expect(pantry).toHaveAttribute('aria-pressed', 'false');

    const customInput = screen.getByRole('textbox', {
      name: 'Custom answer for Which programs should be included?',
    });
    fireEvent.change(customInput, { target: { value: 'After-school tutoring' } });

    fireEvent.click(screen.getByRole('button', { name: 'Send answers' }));
    expect(sent(onExecuteUiAction)).toEqual(['Programs: Youth Mentorship, After-school tutoring']);
  });

  it('paints --phil-ask-accent and --phil-ask-accent-soft from the active domain room', () => {
    const cases: Array<{ room: string; expected: string }> = [
      { room: 'grants', expected: workspaceAccent.grants },
      { room: 'financials', expected: workspaceAccent.financials },
      { room: 'donors', expected: workspaceAccent.donors },
      { room: 'programs', expected: workspaceAccent.programs },
    ];

    for (const { room, expected } of cases) {
      const { unmount } = render(<Harness domainRoom={room} />);
      const root = screen.getByTestId('phil-ask-first');
      expect(root.style.getPropertyValue('--phil-ask-accent')).toBe(expected);
      expect(root.style.getPropertyValue('--phil-ask-accent-soft')).toContain('rgba(');
      unmount();
    }

    const { unmount } = render(
      <Harness domainRoom="grants" questions={[{ ...LISTS, room: 'donors' }]} />,
    );
    expect(screen.getByTestId('phil-ask-first').style.getPropertyValue('--phil-ask-accent')).toBe(
      workspaceAccent.donors,
    );
    unmount();

    // Event planning questions in neutral Phil/Home chat tint to Events orange (#f4703a)
    const eventRender = render(
      <Harness
        domainRoom="phil"
        questions={[
          {
            header: 'Event type',
            question: 'What kind of event are you planning?',
            options: [
              { label: 'Donor appreciation or fundraising event', description: '' },
              { label: 'Volunteer appreciation or recruitment event', description: '' },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByTestId('phil-ask-first').style.getPropertyValue('--phil-ask-accent')).toBe(
      workspaceAccent.events,
    );
    eventRender.unmount();

    // Creation draft capability overrides neutral Home chrome to the target workspace color
    const draftRender = render(
      <PhilAskFirst
        domainRoom="home"
        questions={[{ header: 'Date', question: 'When should this happen?', options: [] }]}
        creationDraft={{
          capability: 'event-create',
          title: 'Fall Gala',
          fields: [{ key: 'date', label: 'Date', state: 'empty' }],
        }}
        onExecuteUiAction={vi.fn()}
      />,
    );
    expect(screen.getByTestId('phil-ask-first').style.getPropertyValue('--phil-ask-accent')).toBe(
      workspaceAccent.events,
    );
    draftRender.unmount();

    // Date and time questions show native date + time pickers and format the chosen answer
    const onExec = vi.fn();
    const dtRender = render(
      <PhilAskFirst
        domainRoom="events"
        questions={[
          {
            header: 'Date and time',
            question: 'What date and time should the event start?',
            fieldKey: 'date_and_timing',
            options: [{ label: 'Next Saturday morning', description: '10am to 12pm' }],
          },
        ]}
        onExecuteUiAction={onExec}
      />,
    );
    const dtWrap = screen.getByTestId('phil-ask-first-datetime');
    const dateInput = dtWrap.querySelector('input[type="date"]') as HTMLInputElement;
    const timeInput = dtWrap.querySelector('input[type="time"]') as HTMLInputElement;
    expect(dateInput).toBeTruthy();
    expect(timeInput).toBeTruthy();
    fireEvent.change(dateInput, { target: { value: '2027-01-16' } });
    fireEvent.change(timeInput, { target: { value: '10:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onExec).toHaveBeenCalledWith(
      expect.objectContaining({ prompt: 'Date and time: 2027-01-16 at 10:00 AM' }),
    );
    dtRender.unmount();
  });

  it('resets state and asks again when a later turn brings a new question', () => {
    const onExecuteUiAction = vi.fn();
    const { rerender } = render(<Harness onExecuteUiAction={onExecuteUiAction} />);
    fireEvent.click(screen.getByRole('button', { name: /First-time donors only/ }));
    expect(screen.queryByTestId('phil-ask-first')).toBeNull();
    rerender(
      <Harness
        onExecuteUiAction={onExecuteUiAction}
        question={{
          header: 'Channel',
          question: 'How should it go out?',
          options: [{ label: 'Text message' }, { label: 'Email' }],
        }}
      />,
    );
    expect(screen.getByRole('group', { name: 'How should it go out?' })).toBeInTheDocument();
  });

  it('renders nothing where no answer can be sent', () => {
    render(<PhilAskFirst question={LISTS} />);
    expect(screen.queryByTestId('phil-ask-first')).toBeNull();
  });
});
