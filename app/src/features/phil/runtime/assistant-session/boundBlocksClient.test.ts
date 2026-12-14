import { describe, expect, it } from 'vitest';
import { BLOCK_CAPS_CLIENT, boundBlocksClient } from './boundBlocksClient';
import { BACKGROUND_TASK_CAPS_CLIENT } from './boundBackgroundTaskBlock';
import type {
  PhilBackgroundTaskBlock,
  PhilBlock,
  PhilDocumentBlock,
  PhilSetupStepBlock,
  PhilSurfaceBlock,
  PhilTableBlock,
} from '@/types/philEnvelope';

/**
 * The documented Edge `BLOCK_CAPS` numbers (from
 * `supabase/functions/_shared/philV3/blocks.io.ts`). Duplicated here on purpose:
 * there is NO cross-runtime import between `src/` and `supabase/functions/` (per
 * `.claude/rules/supabase.md`). This const is the spec contract; the test below
 * asserts the client clamp's caps equal it, so a one-sided drift is a loud failure.
 */
const DOCUMENTED_BLOCK_CAPS = {
  maxBlocks: 24,
  proseMarkdownMax: 4000,
  metricLabelMax: 120,
  metricValueMax: 80,
  metricUnitMax: 24,
  metricDeltaMax: 40,
  metricCaptionMax: 240,
  tableMaxColumns: 8,
  tableMaxRows: 50,
  tableHeaderMax: 80,
  tableCellMax: 400,
  tableCaptionMax: 240,
  calloutTitleMax: 120,
  calloutBodyMax: 2000,
  documentTitleMax: 160,
  documentBodyMax: 24000,
  documentDownloadNameMax: 120,
  surfaceTitleMax: 160,
  surfaceMaxNodes: 60,
  setupStepKeyMax: 80,
  setupAskMax: 160,
  setupWhyMax: 320,
  setupActionLabelMax: 48,
  setupProviderMax: 40,
  toolInventoryMaxOptions: 20,
  toolInventoryKeyMax: 40,
  toolInventoryLabelMax: 40,
  maxCitationsPerBlock: 8,
} as const;

describe('boundBlocksClient', () => {
  it('keeps the client caps in lockstep with the documented Edge BLOCK_CAPS', () => {
    expect(BLOCK_CAPS_CLIENT).toEqual(DOCUMENTED_BLOCK_CAPS);
  });

  it('returns [] for a non-array input (defensive, malformed payload)', () => {
    expect(boundBlocksClient(null)).toEqual([]);
    expect(boundBlocksClient(undefined)).toEqual([]);
    expect(boundBlocksClient('nope')).toEqual([]);
    expect(boundBlocksClient({ kind: 'prose' })).toEqual([]);
  });

  it('drops malformed / unknown entries and keeps the valid ones', () => {
    const blocks = [
      { kind: 'prose', markdown: 'ok' },
      { kind: 'prose', markdown: '   ' }, // empty -> dropped
      { kind: 'metric', label: 'Donors', value: '10' },
      { kind: 'metric', label: '', value: '10' }, // no label -> dropped
      { kind: 'mystery', text: 'x' }, // unknown -> dropped
    ] as unknown as PhilBlock[];
    const out = boundBlocksClient(blocks);
    expect(out).toHaveLength(2);
    expect(out[0].kind).toBe('prose');
    expect(out[1].kind).toBe('metric');
  });

  it('clamps an over-cap list to maxBlocks', () => {
    const blocks: PhilBlock[] = Array.from({ length: BLOCK_CAPS_CLIENT.maxBlocks + 12 }, () => ({
      kind: 'prose',
      markdown: 'ok',
    }));
    expect(boundBlocksClient(blocks)).toHaveLength(BLOCK_CAPS_CLIENT.maxBlocks);
  });

  it('truncates an over-long prose markdown body', () => {
    const blocks: PhilBlock[] = [
      { kind: 'prose', markdown: 'y'.repeat(BLOCK_CAPS_CLIENT.proseMarkdownMax + 200) },
    ];
    const out = boundBlocksClient(blocks);
    expect(out).toHaveLength(1);
    expect((out[0] as { markdown: string }).markdown.length).toBe(
      BLOCK_CAPS_CLIENT.proseMarkdownMax,
    );
  });

  it('normalizes ragged table rows to the column count and drops a column-less table', () => {
    const blocks = [
      { kind: 'table', columns: ['A', 'B'], rows: [['only one'], ['x', 'y', 'z']] },
      { kind: 'table', columns: [], rows: [['x']] }, // no columns -> dropped
    ] as unknown as PhilBlock[];
    const out = boundBlocksClient(blocks);
    expect(out).toHaveLength(1);
    const table = out[0] as PhilTableBlock;
    expect(table.columns).toHaveLength(2);
    for (const row of table.rows) {
      expect(row).toHaveLength(2);
    }
  });

  it('passes a card block through when it carries a card object', () => {
    const blocks: PhilBlock[] = [{ kind: 'card', card: { id: 'c1', kind: 'summary', title: 'T' } }];
    const out = boundBlocksClient(blocks);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('card');
  });

  it('keeps a document block, clamps it, and drops a titleless / bodyless one', () => {
    const blocks = [
      {
        kind: 'document',
        title: 'T'.repeat(BLOCK_CAPS_CLIENT.documentTitleMax + 40),
        format: 'pdf',
        body: 'B'.repeat(BLOCK_CAPS_CLIENT.documentBodyMax + 100),
        downloadName: '../../etc/report.md',
      },
      { kind: 'document', title: '', format: 'markdown', body: 'orphan body' },
      { kind: 'document', title: 'No body', format: 'markdown', body: '' },
    ] as unknown as PhilBlock[];
    const out = boundBlocksClient(blocks);
    expect(out).toHaveLength(1);
    const doc = out[0] as PhilDocumentBlock;
    expect(doc.kind).toBe('document');
    expect(doc.title).toHaveLength(BLOCK_CAPS_CLIENT.documentTitleMax);
    expect(doc.body).toHaveLength(BLOCK_CAPS_CLIENT.documentBodyMax);
    expect(doc.format).toBe('markdown');
    expect(doc.downloadName).toBe('report.md');
  });

  /**
   * The regression this pair pins: `KNOWN_KINDS` shipped listing only the six
   * original kinds while the Edge already emitted `surface` and `setup_step`, so
   * a valid setup card was dropped at ingest and `PhilBlockRenderer` never saw
   * it. Guided setup rendered nothing, end to end, with no error anywhere.
   */
  it('keeps a valid setup_step block and clamps its strings', () => {
    const blocks = [
      {
        kind: 'setup_step',
        stepKey: 'k'.repeat(BLOCK_CAPS_CLIENT.setupStepKeyMax + 10),
        ask: 'a'.repeat(BLOCK_CAPS_CLIENT.setupAskMax + 40),
        why: 'w'.repeat(BLOCK_CAPS_CLIENT.setupWhyMax + 40),
        cost: 'credential',
        actionLabel: 'L'.repeat(BLOCK_CAPS_CLIENT.setupActionLabelMax + 10),
        provider: 'p'.repeat(BLOCK_CAPS_CLIENT.setupProviderMax + 10),
      },
    ] as unknown as PhilBlock[];
    const out = boundBlocksClient(blocks);
    expect(out).toHaveLength(1);
    const step = out[0] as PhilSetupStepBlock;
    expect(step.kind).toBe('setup_step');
    expect(step.stepKey).toHaveLength(BLOCK_CAPS_CLIENT.setupStepKeyMax);
    expect(step.ask).toHaveLength(BLOCK_CAPS_CLIENT.setupAskMax);
    expect(step.why).toHaveLength(BLOCK_CAPS_CLIENT.setupWhyMax);
    expect(step.actionLabel).toHaveLength(BLOCK_CAPS_CLIENT.setupActionLabelMax);
    expect(step.provider).toHaveLength(BLOCK_CAPS_CLIENT.setupProviderMax);
    expect(step.cost).toBe('credential');
  });

  /**
   * Same choke point, third kind. `tool_inventory` is emitted by the Edge for the
   * donor-system rung, and a missing `KNOWN_KINDS` entry would drop it here with
   * no error, exactly as it once dropped every setup card.
   */
  it('keeps a valid tool_inventory block and clamps its strings', () => {
    const blocks = [
      {
        kind: 'tool_inventory',
        stepKey: 'connect_donor_crm',
        ask: 'a'.repeat(BLOCK_CAPS_CLIENT.setupAskMax + 40),
        why: 'w'.repeat(BLOCK_CAPS_CLIENT.setupWhyMax + 40),
        options: [
          { key: 'bloomerang', label: 'Bloomerang' },
          { key: 'neoncrm', label: 'Neon CRM' },
        ],
        actionLabel: 'L'.repeat(BLOCK_CAPS_CLIENT.setupActionLabelMax + 10),
        noneLabel: 'None of these',
      },
    ] as unknown as PhilBlock[];
    const out = boundBlocksClient(blocks);
    expect(out).toHaveLength(1);
    const inv = out[0] as { kind: string; ask: string; why?: string; options: unknown[] };
    expect(inv.kind).toBe('tool_inventory');
    expect(inv.ask).toHaveLength(BLOCK_CAPS_CLIENT.setupAskMax);
    expect(inv.why).toHaveLength(BLOCK_CAPS_CLIENT.setupWhyMax);
    expect(inv.options).toHaveLength(2);
  });

  it('drops a tool_inventory with fewer than two usable options', () => {
    // One option would assert we already know which system they run.
    const blocks = [
      {
        kind: 'tool_inventory',
        stepKey: 'connect_donor_crm',
        ask: 'Which of these do you use?',
        options: [
          { key: 'bloomerang', label: 'Bloomerang' },
          { key: 'BLOOMERANG', label: 'Duplicate' },
        ],
        actionLabel: 'That is everything',
      },
    ] as unknown as PhilBlock[];
    expect(boundBlocksClient(blocks)).toHaveLength(0);
  });

  it('drops a setup_step missing a key, an ask, a label, or carrying an unknown cost', () => {
    const valid = { stepKey: 'connect_bank', ask: 'A', cost: 'credential', actionLabel: 'Go' };
    const blocks = [
      { kind: 'setup_step', ...valid, stepKey: '' },
      { kind: 'setup_step', ...valid, ask: '   ' },
      { kind: 'setup_step', ...valid, actionLabel: '' },
      // An unknown cost is dropped, never defaulted: the cost picks the
      // affordances, so guessing it offers the wrong way out.
      { kind: 'setup_step', ...valid, cost: 'free' },
    ] as unknown as PhilBlock[];
    expect(boundBlocksClient(blocks)).toEqual([]);
  });

  it('keeps a valid surface block, clamps the title, and truncates the node list', () => {
    const nodes = Array.from({ length: BLOCK_CAPS_CLIENT.surfaceMaxNodes + 15 }, (_, i) => ({
      id: `n${i}`,
      component: 'Text',
    }));
    const blocks = [
      {
        kind: 'surface',
        title: 'T'.repeat(BLOCK_CAPS_CLIENT.surfaceTitleMax + 30),
        surface: { version: 1, nodes },
      },
    ] as unknown as PhilBlock[];
    const out = boundBlocksClient(blocks);
    expect(out).toHaveLength(1);
    const surface = out[0] as PhilSurfaceBlock;
    expect(surface.kind).toBe('surface');
    expect(surface.title).toHaveLength(BLOCK_CAPS_CLIENT.surfaceTitleMax);
    expect(surface.surface.nodes).toHaveLength(BLOCK_CAPS_CLIENT.surfaceMaxNodes);
    // Size only. Shape stays the client catalog's job (`parseSurfaceDescriptor`).
    expect(surface.surface.version).toBe(1);
  });

  it('drops a surface with no descriptor or an empty node list', () => {
    const blocks = [
      { kind: 'surface', surface: null },
      { kind: 'surface', surface: { nodes: [] } },
      { kind: 'surface', surface: { nodes: 'not-an-array' } },
    ] as unknown as PhilBlock[];
    expect(boundBlocksClient(blocks)).toEqual([]);
  });

  it('preserves valid pillar accent on metric and table blocks and strips unknown values', () => {
    const blocks = [
      { kind: 'metric', label: 'Runway', value: '6 months', accent: 'financials' },
      { kind: 'metric', label: 'Donors', value: '42', accent: 'donors' },
      { kind: 'metric', label: 'Bad accent', value: '1', accent: 'neon-pink' },
      {
        kind: 'table',
        columns: ['Grant', 'Amount'],
        rows: [['Youth Fund', '$50,000']],
        accent: 'grants',
      },
      {
        kind: 'table',
        columns: ['Program', 'Served'],
        rows: [['After School', '120']],
        accent: 'programs',
      },
      {
        kind: 'table',
        columns: ['Invalid'],
        rows: [['x']],
        accent: 'unknown',
      },
    ] as unknown as PhilBlock[];

    const out = boundBlocksClient(blocks) as Array<PhilBlock & { accent?: unknown }>;
    expect(out).toHaveLength(6);
    expect(out[0].accent).toBe('financials');
    expect(out[1].accent).toBe('donors');
    expect('accent' in out[2]).toBe(false);
    expect(out[3].accent).toBe('grants');
    expect(out[4].accent).toBe('programs');
    expect('accent' in out[5]).toBe(false);
  });

  it('unwraps headerless 2-column prose list tables back to markdown bullet prose blocks', () => {
    const blocks = [
      {
        kind: 'table',
        columns: ['', ''],
        rows: [
          ['QuickBooks Online', 'Syncs accounting data.'],
          ['Salesforce NPSP', 'Tracks donors.'],
          ['Plaid', 'Connects bank feeds.'],
        ],
        citations: [{ kind: 'ledger', table: 'mission_ledger', rowId: 'r1' }],
      },
      {
        kind: 'table',
        columns: ['Integration', 'Purpose'],
        rows: [['QuickBooks Online', 'Accounting']],
      },
    ] as unknown as PhilBlock[];

    const out = boundBlocksClient(blocks);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({
      kind: 'prose',
      markdown:
        '- **QuickBooks Online**: Syncs accounting data.\n- **Salesforce NPSP**: Tracks donors.\n- **Plaid**: Connects bank feeds.',
    });
    expect(out[0].citations).toHaveLength(1);
    expect(out[1].kind).toBe('table');
  });
  /**
   * The background task Start card. Same choke point: a missing `KNOWN_KINDS` entry would drop
   * every proposal here with no error. A card the task table would refuse is dropped instead
   * of offering a Start that cannot succeed.
   */
  it('keeps a valid background_task block, clamps it, and always alerts the Inbox', () => {
    const caps = BACKGROUND_TASK_CAPS_CLIENT;
    const blocks = [
      {
        kind: 'background_task',
        title: 't'.repeat(caps.titleMax + 20),
        taskKind: 'grant_reports',
        steps: Array.from({ length: caps.stepsMax + 3 }, (_, i) => ` Step ${i} `),
        estimatedMinutes: 99999,
        notifyChannels: ['email', 'fax', 'text'],
        allowedActions: ['draft_report', ''],
        citations: Array.from({ length: 20 }, (_, i) => ({ id: `c${i}` })),
      },
      { kind: 'background_task', title: 'No kind', taskKind: 'Bad Kind', steps: ['a'] },
      { kind: 'background_task', title: 'No steps', taskKind: 'ok', steps: [] },
    ] as unknown as PhilBlock[];
    const out = boundBlocksClient(blocks);
    expect(out).toHaveLength(1);
    const card = out[0] as PhilBackgroundTaskBlock;
    expect(card.title).toHaveLength(caps.titleMax);
    expect(card.steps).toHaveLength(caps.stepsMax);
    expect(card.steps[0]).toBe('Step 0');
    expect(card.estimatedMinutes).toBe(caps.estimatedMinutesMax);
    expect(card.notifyChannels).toEqual(['inbox', 'email']);
    expect(card.allowedActions).toEqual(['draft_report']);
    expect(card.citations).toHaveLength(BLOCK_CAPS_CLIENT.maxCitationsPerBlock);
  });
});
