/**
 * Plain-text fallback: every block kind has a text form, every rendering ends
 * with the thread link, and a secure input never prints a value. No `any`.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import type { PhilBlock } from '../blocks.io.ts';
import { BLOCK_KINDS } from '../blocks.io.ts';
import { blockToPlain, renderPlainText, threadLink } from './fallback.ts';
import type { SendToUserMessage } from './types.ts';

const base: SendToUserMessage = {
  text: '',
  blocks: [],
  channels: null,
  expects: 'none',
  choices: null,
  workItemId: null,
  secureInput: null,
  endsTurn: false,
};

const SAMPLES: Record<string, PhilBlock> = {
  prose: {
    kind: 'prose',
    markdown: '## Heads up\n**Rent** is due. See [the lease](https://x.test).',
  },
  metric: { kind: 'metric', label: 'Cash on hand', value: '$12,400', delta: '+8%' },
  table: {
    kind: 'table',
    caption: 'Top donors',
    columns: ['Name', 'Total'],
    rows: [
      ['Ana', '$500'],
      ['Ben', '$400'],
      ['Cy', '$300'],
      ['Di', '$200'],
      ['Ed', '$100'],
      ['Flo', '$50'],
    ],
  },
  callout: { kind: 'callout', tone: 'warning', title: 'Deadline', body: 'Report due Friday.' },
  card: {
    kind: 'card',
    card: {
      id: 'c1',
      kind: 'summary',
      title: 'Grant award',
      summary: 'Recorded the award.',
      fields: [{ key: 'amt', label: 'Amount', type: 'text', value: '$25,000' }],
    },
  },
  document: { kind: 'document', title: 'Board report', format: 'markdown', body: 'x'.repeat(900) },
  surface: { kind: 'surface', title: 'Cash view', surface: { nodes: [{ id: 'n' }] } },
  setup_step: {
    kind: 'setup_step',
    stepKey: 'books',
    ask: "See this year's numbers",
    cost: 'credential',
    actionLabel: 'Connect QuickBooks',
  },
  tool_inventory: {
    kind: 'tool_inventory',
    stepKey: 'tools',
    ask: 'What do you use?',
    options: [
      { key: 'qbo', label: 'QuickBooks' },
      { key: 'lgl', label: 'Little Green Light' },
    ],
    actionLabel: 'That is everything',
  },
  activity: {
    kind: 'activity',
    person: { name: 'Maria Rivera', role: 'Development Director', initials: 'MR' },
    span: { label: 'This week' },
    items: [{ at: '2026-12-10T10:00:00Z', verb: 'edited', object: 'Hartwell application budget' }],
  },
  background_task: {
    kind: 'background_task',
    title: 'Scan California arts grants',
    taskKind: 'research',
    steps: ['Check open deadlines', 'Score mission alignment'],
    estimatedMinutes: 5,
    notifyChannels: ['inbox'],
  },
};

Deno.test('fallback | every block kind in BLOCK_KINDS has a plain text form', () => {
  for (const kind of BLOCK_KINDS) {
    const sample = SAMPLES[kind];
    assert(sample, `no fallback sample for block kind ${kind}`);
    const text = blockToPlain(sample);
    assert(text.length > 0, `${kind} rendered empty`);
    assert(!text.includes('**') && !text.includes('##'), `${kind} kept markdown marks`);
  }
});

Deno.test('fallback | tables cap rows and say how many more', () => {
  const text = blockToPlain(SAMPLES.table);
  assert(text.includes('- Name: Ana; Total: $500'));
  assert(!text.includes('Flo'));
  assert(text.includes('(1 more rows in the thread)'));
});

Deno.test('fallback | documents are excerpted, links keep their url', () => {
  assert(blockToPlain(SAMPLES.document).includes('The full document is in the thread.'));
  assert(blockToPlain(SAMPLES.prose).includes('the lease (https://x.test)'));
});

Deno.test('fallback | every rendering ends with the thread link on mindlight.studio', () => {
  const text = renderPlainText({ ...base, text: 'Hello' }, '/dashboard?thread=t1');
  assert(text.endsWith('Open in Mind Light: https://mindlight.studio/dashboard?thread=t1'));
  assertEquals(threadLink('https://evil.test/x'), 'https://mindlight.studio/dashboard');
  assertEquals(threadLink('//evil.test/x'), 'https://mindlight.studio/dashboard');
});

Deno.test('fallback | a long message is cut but keeps its link', () => {
  const text = renderPlainText({ ...base, text: 'y'.repeat(10_000) }, '/dashboard');
  assert(text.length <= 3000);
  assert(text.endsWith('https://mindlight.studio/dashboard'));
});

Deno.test('fallback | a secure input asks for the thread and prints no value', () => {
  const text = renderPlainText(
    {
      ...base,
      text: 'I need one thing to finish the sync.',
      expects: 'secure_input',
      secureInput: { vaultRequestId: 'vr_1', label: 'the QuickBooks admin password' },
      endsTurn: true,
    },
    '/dashboard',
  );
  assert(text.includes('Open the thread to enter the QuickBooks admin password securely.'));
  assert(!text.includes('vr_1'));
});

Deno.test('fallback | choices and approvals say what reply is wanted', () => {
  const choice = renderPlainText(
    { ...base, text: 'Which?', expects: 'choice', choices: ['A', 'B'] },
    '/dashboard',
  );
  assert(choice.includes('Reply in the thread with one of: A, B.'));
  const approval = renderPlainText(
    { ...base, text: 'Ready.', expects: 'approval', workItemId: 'wi-1' },
    '/dashboard',
  );
  assert(approval.includes('needs your approval in the thread'));
});
