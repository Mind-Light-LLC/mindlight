import { describe, expect, it } from 'vitest';
import { NEW_CONVERSATION_PLACEHOLDER_TITLE } from '../constants/conversationTitles';
import {
  buildFallbackConversationTitle,
  clampConversationActionTitle,
  MAX_FIRST_ACTION_TITLE_CHARS,
  summarizeFirstConversationAction,
} from './firstActionConversationTitle';

describe('clampConversationActionTitle', () => {
  it('returns the placeholder title for empty or punctuation-only input', () => {
    expect(clampConversationActionTitle('')).toBe(NEW_CONVERSATION_PLACEHOLDER_TITLE);
    expect(clampConversationActionTitle('   ,;:\n\t  ')).toBe(NEW_CONVERSATION_PLACEHOLDER_TITLE);
  });

  it('normalizes dashes and whitespace, strips trailing punctuation, and capitalizes', () => {
    const raw = '  q3\u2014donor\u2013retention   review,:;  ';
    expect(clampConversationActionTitle(raw)).toBe('Q3 - donor - retention review');
  });

  it('clamps on a word boundary within maxChars without trailing ellipsis or stop words', () => {
    const raw = 'Draft annual impact report for the board of directors and community partners';
    const clamped = clampConversationActionTitle(raw);

    expect(clamped.length).toBeLessThanOrEqual(MAX_FIRST_ACTION_TITLE_CHARS);
    expect(clamped).toBe('Draft annual impact report');
    expect(clamped.endsWith('...')).toBe(false);
    expect(clamped.endsWith('\u2026')).toBe(false);
  });

  it('slices directly when no word boundary exists at or after index 12', () => {
    const singleLongToken = 'supercalifragilisticexpialidociousnonprofitworkflow';
    const clamped = clampConversationActionTitle(singleLongToken, 20);

    expect(clamped).toBe('Supercalifragilistic');
    expect(clamped.length).toBe(20);
  });
});

describe('buildFallbackConversationTitle', () => {
  it('resolves known slash and backslash manifest commands with optional detail', () => {
    expect(buildFallbackConversationTitle('\\analyze_grant_eligibility')).toBe(
      'Grant NOFO Eligibility',
    );

    const withDetail = buildFallbackConversationTitle(
      '/analyze_grant_eligibility California youth arts resilience fund guidelines and budget',
    );
    expect(withDetail.startsWith('Grant NOFO Eligibility: ')).toBe(true);
    expect(withDetail).toBe('Grant NOFO Eligibility: California youth arts');
  });

  it('humanizes unknown slash command identifiers', () => {
    expect(buildFallbackConversationTitle('/board_packet_prep Q4 treasurer summary. Extra')).toBe(
      'Board Packet Prep: Q4 treasurer summary',
    );
  });

  it('strips repeated greeting and helper leads and parenthetical detail', () => {
    const prompt =
      'Hi Phil, good morning! Could you please review donor retention trends (including recurring pledges)? We meet tomorrow.';
    expect(buildFallbackConversationTitle(prompt)).toBe('Review donor retention trends');
    expect(buildFallbackConversationTitle('Help me with annual gala sponsorships')).toBe(
      'Annual gala sponsorships',
    );
  });

  it('preserves early parenthetical prefixes shorter than 10 leading characters', () => {
    expect(buildFallbackConversationTitle('(Draft) Q4 donor stewardship letter')).toBe(
      '(Draft) Q4 donor stewardship letter',
    );
  });

  it('falls back to the assistant first sentence when the user message is only a greeting', () => {
    expect(
      buildFallbackConversationTitle(
        'Hey Phil!',
        'Here is your Q3 grant pipeline summary. Let me know which deadline to prioritize.',
      ),
    ).toBe('Here is your Q3 grant pipeline summary');
  });

  it('falls back to raw short user input or placeholder when no assistant sentence qualifies', () => {
    expect(buildFallbackConversationTitle('990?', 'Ok.')).toBe('990');
    expect(buildFallbackConversationTitle('   ', null)).toBe(NEW_CONVERSATION_PLACEHOLDER_TITLE);
  });
});

describe('summarizeFirstConversationAction', () => {
  it('summarizes connectorIntake context with or without records phrasing', () => {
    expect(
      summarizeFirstConversationAction({
        userMessage: 'Please sync our records now',
        sourceContext: { connectorIntake: { name: 'QuickBooks' } },
      }),
    ).toBe('Connect QuickBooks records');

    expect(
      summarizeFirstConversationAction({
        userMessage: 'Help me set this up',
        sourceContext: { connectorIntake: { name: ' QuickBooks Online ' } },
      }),
    ).toBe('Connect QuickBooks Online');
  });

  it('ignores non-object connectorIntake payloads and detects connector records prompts', () => {
    expect(
      summarizeFirstConversationAction({
        userMessage: 'Can you import our Salesforce records this week?',
        sourceContext: { connectorIntake: ['invalid'] },
      }),
    ).toBe('Connect Salesforce records');
  });

  it('classifies bare file uploads into Import for tabular files and Review for documents', () => {
    expect(
      summarizeFirstConversationAction({
        userMessage: 'Uploaded a file.',
        attachmentName: 'donors_fy26.csv',
      }),
    ).toBe('Import donors_fy26.csv');

    expect(
      summarizeFirstConversationAction({
        userMessage: '',
        attachmentName: 'budget_forecast.xlsx',
      }),
    ).toBe('Import budget_forecast.xlsx');

    expect(
      summarizeFirstConversationAction({
        userMessage: 'Uploaded a file.',
        attachmentName: 'irs_determination_letter.pdf',
      }),
    ).toBe('Review irs_determination_letter.pdf');
  });

  it('prefers an explicit user prompt over attachment fallback when message is substantive', () => {
    expect(
      summarizeFirstConversationAction({
        userMessage: 'Extract key compliance dates from this award letter',
        attachmentName: 'award_letter.pdf',
      }),
    ).toBe('Extract key compliance dates');
  });

  it('summarizes outbound approval routing from approverNames or route prompt', () => {
    expect(
      summarizeFirstConversationAction({
        userMessage: 'Route outbound message for approval to finance team',
        approverNames: ['Maya Lin', 'Jordan Rivera'],
      }),
    ).toBe('Approval: Maya Lin');

    expect(
      summarizeFirstConversationAction({
        userMessage: 'Route outbound message for approval to Jordan Rivera, Finance Director.',
        approverNames: [],
      }),
    ).toBe('Approval: Jordan Rivera');
  });

  it('returns placeholder for empty input and delegates regular prompts to fallback builder', () => {
    expect(summarizeFirstConversationAction({})).toBe(NEW_CONVERSATION_PLACEHOLDER_TITLE);
    expect(
      summarizeFirstConversationAction({
        userMessage: 'Hello Phil, please draft a thank-you note for major donors.',
      }),
    ).toBe('Draft a thank-you note for major');
  });
});
