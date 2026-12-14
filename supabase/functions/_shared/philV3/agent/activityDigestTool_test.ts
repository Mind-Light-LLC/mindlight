/**
 * get_activity_digest: one read, one `activity_digest` card in the collector,
 * bounded facts back to the model as an aggregate source, nothing written, and
 * the asker's access decides what is read. No `any`. No em dashes.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import {
  activityDigestToolFactory,
  createActivityDigestTool,
  GET_ACTIVITY_DIGEST_TOOL_NAME,
} from './activityDigestTool.ts';
import { createSpecialistCardCollector } from './specialistToolsCards.ts';
import { NAVIGATE_USER_TARGETS } from './navigateTool.ts';
import type { ReadToolContext } from './types.ts';
import {
  type ActivityDigestPort,
  type ActivityDigestQuery,
  emptyDigestRaw,
} from '../digest/activityDigest.port.ts';
import { validateBlock } from '../blocks.io.ts';
import type { PhilV3Block } from '../envelope.ts';
import type { RecordAccess } from '../access/recordKinds.ts';

const NOW = new Date('2026-12-09T16:31:00.000Z');
const CTX = {} as unknown as ReadToolContext;
const LEAD: RecordAccess = { allowed: ['finance', 'donors', 'volunteers'], denied: [], basis: 'leadership' }; // prettier-ignore
const VOLUNTEER: RecordAccess = { allowed: [], denied: ['finance', 'donors', 'volunteers'], basis: 'capabilities' }; // prettier-ignore

function recordingPort(): { port: ActivityDigestPort; queries: ActivityDigestQuery[] } {
  const queries: ActivityDigestQuery[] = [];
  return {
    queries,
    port: {
      load(query) {
        queries.push(query);
        const raw = emptyDigestRaw();
        raw.sections.rows = [
          { id: 's1', title: 'Budget', status: 'done', assigneeId: null, approvedBy: null, approvedAt: null, updatedAt: '2026-12-09T10:00:00.000Z' },
        ]; // prettier-ignore
        raw.gifts.rows = [
          { id: 'g1', amount: 250, currency: 'usd', createdAt: '2026-12-08T10:00:00.000Z', donorName: null },
        ]; // prettier-ignore
        return Promise.resolve(raw);
      },
    },
  };
}

function tool(access: RecordAccess, port: ActivityDigestPort) {
  const cards = createSpecialistCardCollector();
  const t = createActivityDigestTool({
    port,
    scope: { nonprofitId: 'org-a', userId: 'user-1', recordAccess: access },
    cardCollector: cards,
    idPrefix: 'turn-1',
    now: () => NOW,
  });
  return { t, cards };
}

Deno.test('schema: one optional period, the three card windows', () => {
  const { t } = tool(LEAD, recordingPort().port);
  assertEquals(t.tool.name, GET_ACTIVITY_DIGEST_TOOL_NAME);
  const schema = t.tool.inputSchema as { properties: { period: { enum: string[] } }; required?: string[] }; // prettier-ignore
  assertEquals(schema.properties.period.enum, ['today', 'this_week', 'this_month']);
  assertEquals(schema.required, undefined);
});

Deno.test('one call: one read of the month window, one card, an aggregate source', async () => {
  const { port, queries } = recordingPort();
  const { t, cards } = tool(LEAD, port);
  const result = await t.run({}, CTX);
  assert(result.ok);
  assertEquals(queries.length, 1);
  assertEquals(queries[0].nonprofitId, 'org-a');
  assertEquals(queries[0].since.toISOString(), '2026-11-09T16:31:00.000Z');
  assertEquals(result.payload.period, 'this_week');
  assertEquals(result.payload.window, 'Last 7 days');
  assertEquals(cards.cards.length, 1);
  const card = cards.cards[0];
  assertEquals(card.kind, 'activity_digest');
  assertEquals(card.id, 'turn-1-digest-1');
  assertEquals(result.retrieved.length, 1);
  assertEquals(result.retrieved[0].citation, { kind: 'aggregate', read: 'get_activity_digest' });
  assert(result.retrieved[0].snippet.startsWith('this_week (Last 7 days'));
  const kept = validateBlock(cards.blocks[0] as PhilV3Block);
  assert(kept !== null, 'the card block survives the wire validator');
});

Deno.test('open steps are read-only navigations to catalog targets only', async () => {
  const { t, cards } = tool(LEAD, recordingPort().port);
  await t.run({ period: 'this_month' }, CTX);
  const data = cards.cards[0].data as { period: string; periods: Record<string, { rows: Record<string, unknown>[] }> }; // prettier-ignore
  assertEquals(data.period, 'this_month');
  let opened = 0;
  for (const period of Object.values(data.periods)) {
    for (const row of period.rows) {
      const open = row.open as { actionKind: string; risk: string; target: string } | undefined;
      if (!open) continue;
      assertEquals(open.actionKind, 'navigate');
      assertEquals(open.risk, 'read_only');
      assert(NAVIGATE_USER_TARGETS.includes(open.target));
      opened += 1;
    }
  }
  assert(opened > 0, 'rows for catalog workspaces carry an open step');
});

Deno.test('a volunteer: money workspaces are never even asked for', async () => {
  const { port, queries } = recordingPort();
  const { t } = tool(VOLUNTEER, port);
  const result = await t.run({ period: 'this_week' }, CTX);
  assertEquals(queries[0].readable.has('donors'), false);
  assertEquals(queries[0].readable.has('financials'), false);
  const rows = result.payload.rows as { workspace: string }[];
  assertEquals(
    rows.some((r) => r.workspace === 'donors'),
    false,
  );
});

Deno.test('a failed read: no card, a bounded error, nothing thrown', async () => {
  const failing: ActivityDigestPort = { load: () => Promise.reject(new Error('db down: secret')) };
  const { t, cards } = tool(LEAD, failing);
  const result = await t.run({ period: 'today' }, CTX);
  assertEquals(result.ok, false);
  assertEquals(result.payload, { cardEmitted: false, error: 'activity_digest_unavailable' });
  assertEquals(cards.cards.length, 0);
});

Deno.test('an unknown period falls back to this week; the factory binds a collector', async () => {
  const cards = createSpecialistCardCollector();
  const make = activityDigestToolFactory({
    port: recordingPort().port,
    scope: { nonprofitId: 'org-a', userId: null, recordAccess: LEAD },
    now: () => NOW,
  });
  const result = await make(cards).run({ period: 'last_year' }, CTX);
  assertEquals(result.payload.period, 'this_week');
  assertEquals(cards.cards.length, 1);
});
