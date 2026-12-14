import { describe, expect, it } from 'vitest';
import { workspaceAccent } from '@styles/palette';
import {
  ASK_FIRST_PLACEHOLDER,
  OPEN_GATE,
  buildCombinedAskFirstPrompt,
  detectAskFirstDateTimeMode,
  findNextUnansweredIndex,
  formatAskFirstDateTimeValue,
  getQuestionAnswerValues,
  inferAskFirstRoomFromQuestions,
  isNeutralChromeRoom,
  numberKeyPicks,
  resolveAskFirstAccent,
  singleQuestionHint,
  type PhilAskFirstQuestion,
} from './philAskFirstHelpers';

const SAMPLE_QUESTIONS: PhilAskFirstQuestion[] = [
  {
    header: 'Event type',
    question: 'What type of event are you planning?',
    options: [{ label: 'Gala', description: 'Donor dinner' }],
  },
  {
    header: 'Registration',
    question: 'How should registration work?',
    options: [{ label: 'Free RSVP', description: 'Track headcount' }],
  },
];

describe('philAskFirstHelpers', () => {
  it('resolves workspace accents and falls back to phil', () => {
    expect(resolveAskFirstAccent('events')).toBeTruthy();
    expect(resolveAskFirstAccent('settings:organization')).toBeTruthy();
    expect(resolveAskFirstAccent(undefined)).toBe(resolveAskFirstAccent('unknown-room'));
    expect(ASK_FIRST_PLACEHOLDER).toContain('answer');
    expect(OPEN_GATE.availability).toBe('available');
  });

  it('builds combined Header: value prompt lines from picked and custom answers', () => {
    expect(getQuestionAnswerValues(0, { 0: ['Gala'] }, { 0: '  Fall benefit ' })).toEqual([
      'Gala',
      'Fall benefit',
    ]);
    expect(
      buildCombinedAskFirstPrompt(
        SAMPLE_QUESTIONS,
        { 0: ['Gala'], 1: [] },
        { 0: '', 1: 'Free RSVP' },
      ),
    ).toBe('Event type: Gala\nRegistration: Free RSVP');
  });

  it('finds next unanswered index with wrap-around and returns null when all answered', () => {
    expect(findNextUnansweredIndex(0, 3, (i) => i === 0)).toBe(1);
    expect(findNextUnansweredIndex(2, 3, (i) => i === 2)).toBe(0);
    expect(findNextUnansweredIndex(0, 2, () => true)).toBeNull();
  });

  it('formats single-question hints for 0, 1, 2, and 3+ options', () => {
    expect(singleQuestionHint(0)).toContain('Type your answer');
    expect(singleQuestionHint(1)).toContain('press 1');
    expect(singleQuestionHint(2)).toContain('press 1 or 2');
    expect(singleQuestionHint(4)).toContain('press 1 to 4');
  });

  it('allows number keys only when no text input is being edited', () => {
    const root = document.createElement('div');
    const btn = document.createElement('button');
    root.appendChild(btn);
    const input = document.createElement('input');
    const composer = document.createElement('textarea');
    expect(numberKeyPicks(null, root, composer)).toBe(false);
    expect(numberKeyPicks(input, root, composer)).toBe(false);
    expect(numberKeyPicks(composer, root, composer)).toBe(true);
    composer.value = 'typing';
    expect(numberKeyPicks(composer, root, composer)).toBe(false);
    expect(numberKeyPicks(btn, root, composer)).toBe(true);
    expect(numberKeyPicks(document.body, root, composer)).toBe(true);
  });

  it('resolves workspace accents across every stakeholder user type and infers activity rooms', () => {
    expect(resolveAskFirstAccent('events')).toBe(workspaceAccent.events);
    expect(resolveAskFirstAccent('packets')).toBe(workspaceAccent.events);
    expect(resolveAskFirstAccent('committees')).toBe(workspaceAccent.events);
    expect(resolveAskFirstAccent('site-visits')).toBe(workspaceAccent.events);
    expect(resolveAskFirstAccent('appointments')).toBe(workspaceAccent.events);
    expect(resolveAskFirstAccent('drawdowns')).toBe(workspaceAccent.financials);
    expect(resolveAskFirstAccent('fiduciary')).toBe(workspaceAccent.financials);
    expect(resolveAskFirstAccent('tax-receipts')).toBe(workspaceAccent.financials);
    expect(resolveAskFirstAccent('rfps')).toBe(workspaceAccent.grants);
    expect(resolveAskFirstAccent('audit-review')).toBe(workspaceAccent.grants);
    expect(resolveAskFirstAccent('impact-proof')).toBe(workspaceAccent.grants);
    expect(resolveAskFirstAccent('grantees')).toBe(workspaceAccent.campaigns);
    expect(resolveAskFirstAccent('wallet-pass')).toBe(workspaceAccent.campaigns);
    expect(resolveAskFirstAccent('pantry')).toBe(workspaceAccent.programs);
    expect(resolveAskFirstAccent('resolutions')).toBe(workspaceAccent.verification);
    expect(resolveAskFirstAccent('receipts')).toBe(workspaceAccent.donors);
    expect(resolveAskFirstAccent('volunteering')).toBe(workspaceAccent.team);
    expect(resolveAskFirstAccent('channels')).toBe(workspaceAccent.map);

    expect(isNeutralChromeRoom('phil')).toBe(true);
    expect(isNeutralChromeRoom('home')).toBe(true);
    expect(isNeutralChromeRoom('events')).toBe(false);

    expect(
      inferAskFirstRoomFromQuestions([
        {
          header: 'Event type',
          question: 'What kind of event are you planning?',
          options: [
            { label: 'Donor appreciation or fundraising event', description: '' },
            { label: 'Volunteer appreciation or recruitment event', description: '' },
          ],
        },
      ]),
    ).toBe('events');
    expect(
      inferAskFirstRoomFromQuestions([
        { header: 'Drawdown', question: 'Which grant drawdown schedule?', options: [] },
      ]),
    ).toBe('grants');
    expect(
      inferAskFirstRoomFromQuestions([
        { header: 'Budget', question: 'What is the monthly budget cap?', options: [] },
      ]),
    ).toBe('financials');
  });

  it('detects date/time questions and formats native date and time values', () => {
    expect(
      detectAskFirstDateTimeMode({
        header: 'Date and time',
        question: 'When is the event?',
        fieldKey: 'date_and_timing',
        options: [],
      }),
    ).toBe('datetime');
    expect(
      detectAskFirstDateTimeMode({
        header: 'Deadline',
        question: 'What is the submission deadline?',
        options: [],
      }),
    ).toBe('date');
    expect(
      detectAskFirstDateTimeMode({
        header: 'Start time',
        question: 'What start time works best?',
        options: [],
      }),
    ).toBe('time');
    expect(
      detectAskFirstDateTimeMode({
        header: 'Venue',
        question: 'Where will you host it?',
        options: [],
      }),
    ).toBeNull();
    expect(formatAskFirstDateTimeValue('2027-01-16', '10:00')).toBe('2027-01-16 at 10:00 AM');
    expect(formatAskFirstDateTimeValue('2027-01-16', '18:30')).toBe('2027-01-16 at 6:30 PM');
    expect(formatAskFirstDateTimeValue('2027-01-16', '')).toBe('2027-01-16');
  });
});
