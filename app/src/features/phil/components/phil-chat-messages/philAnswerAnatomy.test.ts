import { describe, expect, it } from 'vitest';
import type { PhilBlock } from '@/types/philEnvelope';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';
import type { PhilTurnReceipt } from '../../runtime/philTurnReceipt';
import {
  formatTraceSeconds,
  isFigureBlock,
  philTraceLine,
  philWorkingSummary,
  splitAnswerBlocks,
  splitAssistantAnswerBeats,
} from './philAnswerAnatomy';

const step = (over: Partial<PhilLiveToolStep>): PhilLiveToolStep => ({
  toolInvocationId: 't',
  toolName: 'list_donors',
  label: 'reading your donors',
  status: 'done',
  ok: true,
  toolClass: 'read',
  ...over,
});

describe('philWorkingSummary', () => {
  it('is null when the turn ran no steps', () => {
    expect(philWorkingSummary([])).toBeNull();
  });

  it('names the areas the finished reads consulted, once each, in order', () => {
    expect(
      philWorkingSummary([
        step({ toolInvocationId: 'a', surface: 'Donors' }),
        step({ toolInvocationId: 'b', surface: 'Finances' }),
        step({ toolInvocationId: 'c', surface: 'Donors' }),
      ]),
    ).toBe('Read Donors and Finances');
    expect(
      philWorkingSummary([
        step({ toolInvocationId: 'a', surface: 'Donors' }),
        step({ toolInvocationId: 'b', surface: 'Grants' }),
        step({ toolInvocationId: 'c', surface: 'Finances' }),
      ]),
    ).toBe('Read Donors, Grants and Finances');
  });

  it('never names a failed read or an action, and falls back to the step count', () => {
    expect(
      philWorkingSummary([
        step({ toolInvocationId: 'a', surface: 'Donors', ok: false }),
        step({ toolInvocationId: 'b', surface: 'Finances', toolClass: 'action' }),
      ]),
    ).toBe('Worked through 2 steps');
  });

  it('counts the records the receipt says the reads fed Phil, in the areas they came from', () => {
    const receipt = receiptOf([
      ['get_burn_summary', 1],
      ['list_recent_transactions', 5],
      ['list_funds', 2],
    ]);
    expect(philWorkingSummary([step({ surface: 'Finance' })], receipt)).toBe(
      'Checked 8 records in Finance',
    );
    expect(philWorkingSummary([], receiptOf([['list_donors', 1]]))).toBe('Checked 1 record');
  });

  it('says plainly when the reads found nothing', () => {
    expect(philWorkingSummary([step({ surface: 'Donors' })], receiptOf([['list_donors', 0]]))).toBe(
      'Found no records in Donors',
    );
  });
});

function receiptOf(reads: Array<[string, number]>): PhilTurnReceipt {
  return {
    toolsOffered: [],
    toolsCalled: reads.map(([tool]) => tool),
    recordsConsulted: reads.map(([tool, records]) => ({ tool, records })),
    handback: null,
  };
}

describe('philTraceLine', () => {
  // The live "Financial Health Assessment" turn, 2026-11-13.
  const fin = (toolName: string, label: string, durationMs: number) =>
    step({ toolInvocationId: toolName, toolName, label, surface: 'Finance', durationMs });
  const finance: PhilLiveToolStep[] = [
    fin('get_burn_summary', 'Checking your monthly spending', 344),
    fin('list_recent_transactions', 'Reading recent transactions', 342),
    fin('list_funds', 'Reading your funds', 336),
    fin('get_board_money_pack', 'Pulling your board finances pack', 342),
  ];
  const receipt = receiptOf([
    ['get_burn_summary', 1],
    ['list_recent_transactions', 5],
    ['get_board_money_pack', 1],
    ['list_funds', 1],
  ]);

  it('is null for a turn that ran nothing', () => {
    expect(philTraceLine({ steps: [] })).toBeNull();
  });

  it('reads as one line with the summed step time, as the live finance turn did', () => {
    const trace = philTraceLine({ steps: finance, receipt });
    expect(trace?.summary).toBe('Checked 8 records in Finance');
    expect(trace?.seconds).toBe('1.4 s');
  });

  it('opens to one row per step, each with its own area, records and time', () => {
    const rows = philTraceLine({ steps: finance, receipt })?.rows ?? [];
    expect(rows.map((row) => [row.text, row.detail])).toEqual([
      ['Checking your monthly spending', 'Finance · 1 record · 0.3 s'],
      ['Reading recent transactions', 'Finance · 5 records · 0.3 s'],
      ['Reading your funds', 'Finance · 1 record · 0.3 s'],
      ['Pulling your board finances pack', 'Finance · 1 record · 0.3 s'],
    ]);
  });

  it('keeps the receipt reads a reloaded turn lost from its log, and adds the trace rows', () => {
    const trace = philTraceLine({
      steps: [],
      receipt: receiptOf([['list_recent_donations', 12]]),
      extraRows: ['Searched the web for California Arts Council deadline'],
    });
    expect(trace?.summary).toBe('Checked 12 records');
    expect(trace?.seconds).toBeNull();
    expect(trace?.rows.map((row) => [row.text, row.detail])).toEqual([
      ['Reading recent donations', '12 records'],
      ['Searched the web for California Arts Council deadline', null],
    ]);
  });

  it('counts the trace rows when there were no steps and no receipt', () => {
    const trace = philTraceLine({ steps: [], extraRows: ['Used the intake skill', 'Reading x'] });
    expect(trace?.summary).toBe('Worked through 2 steps');
  });

  it('marks a failed step in its row rather than hiding it', () => {
    const trace = philTraceLine({
      steps: [step({ toolName: 'list_top_donors', label: 'Ranking your top donors', ok: false })],
    });
    expect(trace?.rows[0].text).toBe("Couldn't rank your top donors");
  });
});

describe('formatTraceSeconds', () => {
  it('reads like the mockup, with a space before the unit', () => {
    expect(formatTraceSeconds(800)).toBe('0.8 s');
    expect(formatTraceSeconds(12_400)).toBe('12 s');
    expect(formatTraceSeconds(undefined)).toBeNull();
    expect(formatTraceSeconds(0)).toBeNull();
  });
});

describe('splitAnswerBlocks', () => {
  const prose = { kind: 'prose', text: 'Lead.' } as unknown as PhilBlock;
  const metric = { kind: 'metric', label: 'Runway', value: '8.4 months' } as unknown as PhilBlock;
  const table = { kind: 'table', columns: ['A'], rows: [['1']] } as unknown as PhilBlock;

  it('keeps all figures and tables inline in order without folding them into Details', () => {
    const { inline, folded } = splitAnswerBlocks([prose, metric, table, prose, metric]);
    expect(inline).toEqual([prose, metric, table, prose, metric]);
    expect(folded).toEqual([]);
  });

  it('folds nothing when there is at most one figure', () => {
    expect(splitAnswerBlocks([prose, table]).folded).toEqual([]);
  });

  it('treats only metric and table as figures', () => {
    expect(isFigureBlock(metric)).toBe(true);
    expect(isFigureBlock(table)).toBe(true);
    expect(isFigureBlock(prose)).toBe(false);
  });
});

describe('interpretation steps in philWorkingSummary and philTraceLine', () => {
  const grantTool = step({
    toolInvocationId: 'g1',
    toolName: 'list_open_grants',
    label: 'Checking your open grants',
    surface: 'Grants',
    durationMs: 800,
  });
  const interpretation = step({
    toolInvocationId: 'model_update_r1',
    toolName: 'model_update',
    kind: 'interpretation',
    surface: 'Donors',
    label: 'Comparing grant deadlines against FY26 cash reserve.',
    progressNote: 'Comparing grant deadlines against FY26 cash reserve.',
    durationMs: 400,
  });

  it('ignores interpretation steps when summarizing counts, areas, and durations', () => {
    const receipt: PhilTurnReceipt = {
      toolsOffered: [],
      toolsCalled: ['list_open_grants'],
      recordsConsulted: [{ tool: 'list_open_grants', records: 3 }],
      handback: null,
    };

    expect(philWorkingSummary([grantTool, interpretation], receipt)).toBe(
      'Checked 3 records in Grants',
    );
    expect(philWorkingSummary([grantTool, interpretation])).toBe('Read Grants');
    expect(philWorkingSummary([interpretation])).toBeNull();
    expect(
      philWorkingSummary([step({ toolInvocationId: 's1', surface: undefined }), interpretation]),
    ).toBe('Worked through 1 step');

    const trace = philTraceLine({
      steps: [grantTool, interpretation],
      receipt,
    });
    expect(trace?.summary).toBe('Checked 3 records in Grants');
    expect(trace?.seconds).toBe('0.8 s');
    expect(trace?.rows).toEqual([
      {
        key: 'g1',
        text: 'Checking your open grants',
        detail: 'Grants · 3 records · 0.8 s',
        kind: 'tool',
      },
      {
        key: 'model_update_r1',
        text: 'Comparing grant deadlines against FY26 cash reserve.',
        detail: '0.4 s',
        kind: 'interpretation',
      },
    ]);
  });
});

describe('splitAssistantAnswerBeats', () => {
  it('returns [] for empty text and keeps short multi-paragraph answers in 1 beat', () => {
    expect(splitAssistantAnswerBeats('   \n  ')).toEqual([]);
    const shortReply =
      "I checked your Grants workspace and didn't find an obligation due this week.\n\nShare a funder name if you'd like me to search archived awards.";
    const beats = splitAssistantAnswerBeats(shortReply);
    expect(beats).toHaveLength(1);
    expect(beats[0]).toMatchObject({
      id: 'beat-0',
      kind: 'prose',
      markdown: shortReply,
    });
  });

  it('splits sections on horizontal rules and classifies findings vs proposals', () => {
    const markdown = [
      'What I found across your 3 active grants:',
      '- Oak Foundation Q2 report is due May 30.',
      '- River Fund renewal window opens June 10.',
      '',
      '---',
      '',
      "Here's what I'd propose for your team next week:",
      '1. Assign the Oak Foundation report draft.',
      '2. Stage the River Fund renewal checklist.',
    ].join('\n');

    const beats = splitAssistantAnswerBeats(markdown);
    expect(beats).toHaveLength(2);
    expect(beats[0].id).toBe('beat-0');
    expect(beats[0].kind).toBe('findings');
    expect(beats[0].markdown).toContain('Oak Foundation Q2 report');
    expect(beats[1].id).toBe('beat-1');
    expect(beats[1].kind).toBe('proposal');
    expect(beats[1].markdown).toContain("Here's what I'd propose");
  });

  it('splits on level-2/3 headings and proposal transitions without separating a heading from its body', () => {
    const markdown = [
      '## Findings',
      'Based on donor records, 12 recurring gifts renewed in Q1.',
      '',
      '### Proposed programs',
      "Here's what I'd propose to organize Q2 outreach:",
      '- Donor stewardship track',
      '',
      'Next, I staged a draft program record for board review.',
    ].join('\n');

    const beats = splitAssistantAnswerBeats(markdown);
    expect(beats).toHaveLength(3);
    expect(beats.map((b) => [b.id, b.kind])).toEqual([
      ['beat-0', 'findings'],
      ['beat-1', 'proposal'],
      ['beat-2', 'proposal'],
    ]);
    expect(beats[1].markdown).toContain('### Proposed programs');
    expect(beats[1].markdown).toContain("Here's what I'd propose");
    expect(beats[2].markdown).toBe('Next, I staged a draft program record for board review.');
  });

  it('does not split on rules, headings, or markdown tables inside fenced code blocks', () => {
    const markdown = [
      'Summary of imported config:',
      '',
      '```markdown',
      '---',
      '## Not a beat',
      '---',
      '```',
      '',
      '| Grant | Amount |',
      '| --- | --- |',
      '| Valley | $10,000 |',
    ].join('\n');

    const beats = splitAssistantAnswerBeats(markdown);
    expect(beats).toHaveLength(1);
    expect(beats[0].kind).toBe('prose');
  });
});
