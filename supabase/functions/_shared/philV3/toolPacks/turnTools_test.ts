/**
 * The per-turn tool list and the load_tools reducer. No `any`.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import type { ProviderTool } from '../providers/types.ts';
import { applyLoadTools, buildTurnTools, initialToolState } from './turnTools.ts';

const tool = (name: string): ProviderTool => ({
  name,
  description: `${name} description`,
  inputSchema: { type: 'object', properties: {} },
});

const CANDIDATES: ProviderTool[] = [
  tool('send_to_user'),
  tool('navigate_user'),
  tool('list_open_work_items'),
  tool('list_open_grants'),
  tool('grant_draft'),
  tool('list_recent_transactions'),
  tool('list_top_donors'),
  tool('list_active_programs'),
  tool('get_integration_status'),
  tool('list_lgl_records'),
  tool('create_constituent_in_lgl'),
  tool('mystery_tool'),
];

const names = (tools: ProviderTool[]) => tools.map((t) => t.name);

Deno.test('turn tools | core at full schema, other packs only by name in load_tools', () => {
  const turn = buildTurnTools(initialToolState(null), CANDIDATES);
  assertEquals(names(turn.tools), [
    'send_to_user',
    'navigate_user',
    'list_open_work_items',
    'load_tools',
  ]);
  assertEquals(
    turn.available.map((p) => [p.name, p.toolCount]),
    [
      ['grants', 2],
      ['finances', 2],
      ['programs', 1],
      ['connectors', 3],
    ],
  );
  const load = turn.tools[turn.tools.length - 1];
  assert(load.description.includes('grants (2):'));
  assertEquals((load.inputSchema.properties as { pack: { enum: string[] } }).pack.enum, [
    'grants',
    'finances',
    'programs',
    'connectors',
  ]);
});

Deno.test('turn tools | a tool in no pack is not offered and is reported', () => {
  const turn = buildTurnTools(initialToolState(null), CANDIDATES);
  assertEquals(turn.unassigned, ['mystery_tool']);
  assert(!names(turn.tools).includes('mystery_tool'));
});

Deno.test('turn tools | the surface pack is preloaded', () => {
  const turn = buildTurnTools(initialToolState('grants:app-1'), CANDIDATES);
  assertEquals(turn.loaded, ['grants']);
  assert(names(turn.tools).includes('list_open_grants'));
  assert(names(turn.tools).includes('grant_draft'));
  assert(!turn.available.some((p) => p.name === 'grants'));
});

Deno.test('turn tools | load_tools adds a pack for the rest of the turn', () => {
  const start = initialToolState('home');
  const first = applyLoadTools(start, { pack: 'finances' });
  assert(first.ok);
  if (!first.ok) return;
  assertEquals(first.added, 'finances');
  const second = applyLoadTools(first.state, { pack: 'connectors' });
  assert(second.ok);
  if (!second.ok) return;
  const turn = buildTurnTools(second.state, CANDIDATES);
  assertEquals(turn.loaded, ['finances', 'connectors']);
  for (const name of ['list_recent_transactions', 'list_top_donors', 'list_lgl_records']) {
    assert(names(turn.tools).includes(name), name);
  }
  assertEquals(names(turn.tools)[turn.tools.length - 1], 'load_tools');
});

Deno.test('turn tools | loading a pack twice is a no-op', () => {
  const once = applyLoadTools({ loaded: ['grants'] }, { pack: 'grants' });
  assert(once.ok);
  if (once.ok) {
    assertEquals(once.added, null);
    assertEquals(once.addedPacks, []);
    assertEquals(once.state.loaded, ['grants']);
  }
});

Deno.test(
  'turn tools | load_tools loads multiple packs in one call via packs or pack+packs',
  () => {
    const start = initialToolState(null);
    const multi = applyLoadTools(start, { packs: ['grants', 'finances', 'grants'] });
    assert(multi.ok);
    if (!multi.ok) return;
    assertEquals(multi.added, 'grants');
    assertEquals(multi.addedPacks, ['grants', 'finances']);
    assertEquals(multi.state.loaded, ['grants', 'finances']);

    const combined = applyLoadTools(multi.state, {
      pack: 'finances',
      packs: ['programs', 'connectors'],
    });
    assert(combined.ok);
    if (!combined.ok) return;
    assertEquals(combined.added, 'programs');
    assertEquals(combined.addedPacks, ['programs', 'connectors']);
    const turn = buildTurnTools(combined.state, CANDIDATES);
    assertEquals(turn.loaded, ['grants', 'finances', 'programs', 'connectors']);
    assertEquals(turn.available, []);
    for (const name of [
      'list_open_grants',
      'list_recent_transactions',
      'list_active_programs',
      'list_lgl_records',
    ]) {
      assert(names(turn.tools).includes(name), name);
    }
  },
);

Deno.test('turn tools | unknown or malformed packs fail closed, state unchanged', () => {
  const state = { loaded: ['grants'] as const };
  for (const args of [
    { pack: 'donors' },
    { pack: 'core' },
    { pack: 'Grants' },
    { pack: '__proto__' },
    { pack: 7 },
    { packs: [] },
    { packs: 'grants' },
    { packs: ['finances', 'donors'] },
    { packs: ['finances', 'core'] },
    { pack: 'finances', packs: ['bogus'] },
    {},
    null,
    [],
    'grants',
    { pack: 'finances', also: 'programs' },
  ]) {
    const result = applyLoadTools(state, args);
    assert(!result.ok, `expected refusal for ${JSON.stringify(args)}`);
    assertEquals(result.state, state);
    if (!result.ok && JSON.stringify(args).includes('donors')) {
      assert(result.error.includes('grants, finances, programs, connectors'));
    }
  }
});

Deno.test('turn tools | duplicates and a caller-supplied load_tools are dropped', () => {
  const turn = buildTurnTools(initialToolState(null), [
    tool('send_to_user'),
    tool('send_to_user'),
    tool('load_tools'),
  ]);
  assertEquals(names(turn.tools), ['send_to_user', 'load_tools']);
  assertEquals(turn.available, []);
  assert(turn.tools[1].description.includes('No other pack has tools this turn.'));
});
