/**
 * The five canonical Phil answers the visual loop judges (answer standard,
 * 10/19): a figure, a table, a draft to approve, no access, and "I don't know".
 * Each is one question and one finished answer, laid out by the real message
 * body, so the frames show the anatomy exactly as a person sees it. Fixtures
 * only: example values for Mind Light Demo Nonprofit, nothing read or written.
 */
export const PHIL_ANSWER_STATES = ['figure', 'table', 'draft', 'no-access', 'unknown'] as const;
export type PhilAnswerState = (typeof PHIL_ANSWER_STATES)[number];

export function parsePhilAnswerState(raw: string | null): PhilAnswerState {
  return (PHIL_ANSWER_STATES as readonly string[]).includes(raw ?? '')
    ? (raw as PhilAnswerState)
    : 'figure';
}

type Step = {
  toolInvocationId: string;
  toolName: string;
  label: string;
  status: 'done';
  ok: boolean;
  toolClass: 'read';
  surface?: string;
};

const read = (id: string, toolName: string, label: string, surface: string): Step => ({
  toolInvocationId: id,
  toolName,
  label,
  status: 'done',
  ok: true,
  toolClass: 'read',
  surface,
});

const followUp = (label: string) => ({
  type: 'seed_followup' as const,
  label,
  prompt: label,
  submit: false,
  gate: { activityKey: 'phil.chat', availability: 'available' as const, reasonCode: 'ok' },
});

const source = (id: string, label: string, kind: string) => ({
  citationId: id,
  label,
  sourceClass: 'verified_internal',
  raw: { kind },
});

const IRS_CLAUSE = {
  source: 'IRS Publication 1771',
  clause: 'A written acknowledgment is required for any single contribution of $250 or more.',
};

const ack = (
  giftId: string,
  donorName: string,
  amountMinor: number,
  receivedOn: string,
  preview: string,
) => ({
  giftId,
  donorName,
  amountMinor,
  receivedOn,
  jurisdictionClause: IRS_CLAUSE,
  preview,
});

/** A question and the answer to it, in the shape the chat renders. */
export interface PhilAnswerFixture {
  question: string;
  answer: Record<string, unknown>;
}

const base = { role: 'assistant' as const, shouldType: false };

export const PHIL_ANSWER_FIXTURES: Record<PhilAnswerState, PhilAnswerFixture> = {
  figure: {
    question: 'How much runway do we have?',
    answer: {
      ...base,
      id: 'preview-figure',
      content:
        'About 8.4 months at your current burn, counting only finances you are free to spend.',
      thinkingLog: [read('f1', 'get_financial_summary', 'reading your finances', 'Finances')],
      blocks: [
        {
          kind: 'prose',
          markdown:
            'About 8.4 months at your current burn, counting only finances you are free to spend.',
        },
        {
          kind: 'metric',
          label: 'Runway',
          value: '8.4 months',
          caption: '$190,200 available to operate, divided by $22,600 monthly burn',
        },
        {
          kind: 'prose',
          markdown:
            'Restricted gifts are held out, so a grant for youth housing never counts as rent. Burn is the average of your last three months.',
        },
      ],
      sourceCitations: [source('c1', 'Finances', 'finance')],
      uiActions: [followUp('What would change it'), followUp('Tell me if it drops under 6 months')],
    },
  },
  table: {
    question: 'Who gave this month and has not been thanked yet?',
    answer: {
      ...base,
      id: 'preview-table',
      content: '',
      thinkingLog: [
        read('t1', 'list_gifts', 'reading your gifts', 'Donors'),
        read('t2', 'list_acknowledgments', 'checking your thank-you log', 'Donors'),
      ],
      blocks: [
        {
          kind: 'prose',
          markdown:
            '4 gifts this month have no thank-you yet, $2,350 in all. The oldest is 9 days.',
        },
        {
          kind: 'table',
          columns: ['Gift', 'Fund', 'Amount', 'Waiting'],
          rows: [
            ['Oct 10', 'General fund', '$1,000', '9 days'],
            ['Oct 13', 'Youth program', '$750', '6 days'],
            ['Oct 16', 'Monthly gift', '$500', '3 days'],
            ['Oct 18', 'General fund', '$100', '1 day'],
          ],
        },
        {
          kind: 'prose',
          markdown: 'Your thank-you window is 7 days, so the first one is overdue.',
        },
      ],
      sourceCitations: [source('c2', 'Donors', 'donor')],
      uiActions: [followUp('Draft the four notes'), followUp('Thank new gifts every Friday')],
    },
  },
  draft: {
    question: 'Draft thank-you letters for this week’s gifts.',
    answer: {
      ...base,
      id: 'preview-draft',
      content: '',
      thinkingLog: [read('d1', 'list_gifts', 'reading your gifts', 'Donors')],
      blocks: [
        {
          kind: 'prose',
          markdown:
            'Two gifts this week need a written acknowledgment. I drafted both letters from the gift record. Nothing sends until you approve.',
        },
        {
          kind: 'finances.acknowledgment_batch',
          id: 'ack-preview',
          currency: 'USD',
          letters: [
            ack(
              'g1',
              'Donor one',
              100_000,
              '2026-10-10',
              'Thank you for your gift to the general fund.',
            ),
            ack(
              'g2',
              'Donor two',
              75_000,
              '2026-10-13',
              'Thank you for your gift to the youth program.',
            ),
          ],
          requiresApproval: true,
          approvalRevision: 3,
        },
      ],
      sourceCitations: [source('c3', 'Donors', 'donor')],
      uiActions: [followUp('Remind me Friday if any are unsent')],
    },
  },
  'no-access': {
    question: 'What did we spend on the youth program last quarter?',
    answer: {
      ...base,
      id: 'preview-no-access',
      content:
        'I can’t see your accounting yet, so I can’t give you a spending total. Connect QuickBooks and I’ll answer from your books, with every figure cited.',
      thinkingLog: [read('n1', 'get_financial_summary', 'looking for your books', 'Finances')],
      uiActions: [
        {
          type: 'open_integration_connect' as const,
          label: 'Connect QuickBooks',
          provider: 'quickbooks',
          gate: {
            activityKey: 'integrations.connect',
            availability: 'available' as const,
            reasonCode: 'ok',
          },
        },
      ],
    },
  },
  unknown: {
    question: 'What is our board’s giving rate this year?',
    answer: {
      ...base,
      id: 'preview-unknown',
      content:
        'I don’t know. Your records don’t mark which donors sit on the board, so I can’t tell board gifts apart from the rest. I won’t guess, because a funder may ask for this number.\n\nIf you tag your board members in Donors, I can work it out from the gifts you already have.',
      thinkingLog: [
        read('u1', 'list_donors', 'reading your donors', 'Donors'),
        read('u2', 'get_board_roster', 'looking for your board roster', 'Team'),
      ],
      uiActions: [followUp('Show me how to tag board members')],
    },
  },
};
