/**
 * who_can_do: dark when `phil.human_only_handoff` is off, one approver read per
 * call for the act's capability key, names and "you" for the asker, a block
 * callout, an aggregate source, nothing written, and no read for anyone who is
 * not a signed-in member. The production reader runs the real `listApprovers`
 * over a scripted client. No `any`. No em dashes.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { ApproverListEntry } from '../../philApproverResolver.ts';
import type { PhilV3CalloutBlock } from '../envelope.ts';
import {
  type ApproverReader,
  approverReaderFor,
  createWhoCanTool,
  WHO_CAN_DO_TOOL_NAME,
  whoCanToolFor,
} from './whoCanTool.ts';
import type { ReadToolContext } from './types.ts';

const CTX = {} as unknown as ReadToolContext;
const ORG = 'org-a';
const DEV: ApproverListEntry = { profileId: 'p-dev', teamMemberId: 't-dev', displayName: 'Dev Patel', role: 'admin', via: 'capability_route' }; // prettier-ignore
const ME: ApproverListEntry = { profileId: 'p-me', teamMemberId: 't-me', displayName: 'Rosa Diaz', role: 'owner', via: 'operator_role' }; // prettier-ignore

function recordingReader(entries: ApproverListEntry[]): {
  read: ApproverReader;
  calls: Array<{ nonprofitId: string; capabilityKey: string }>;
} {
  const calls: Array<{ nonprofitId: string; capabilityKey: string }> = [];
  return {
    calls,
    read: (input) => {
      calls.push(input);
      return Promise.resolve(entries);
    },
  };
}

Deno.test('flag off: no tool, so the turn offers exactly what main offers', () => {
  const { read, calls } = recordingReader([DEV]);
  const scope = { nonprofitId: ORG, userId: 'p-me' };
  assertEquals(whoCanToolFor({ enabled: false, readApprovers: read, scope }), null);
  assertEquals(whoCanToolFor({ enabled: undefined, readApprovers: read, scope }), null);
  assertEquals(calls.length, 0);
  const on = whoCanToolFor({ enabled: true, readApprovers: read, scope });
  assertEquals(on?.tool.name, WHO_CAN_DO_TOOL_NAME);
});

Deno.test('schema: one required act from the human-only list', () => {
  const t = createWhoCanTool({ readApprovers: recordingReader([]).read, scope: { nonprofitId: ORG, userId: 'p-me' } }); // prettier-ignore
  assertEquals(t.capabilityName, 'who_can_do');
  const schema = t.tool.inputSchema as { properties: { act: { enum: string[] } }; required: string[] }; // prettier-ignore
  assertEquals(schema.required, ['act']);
  assert(schema.properties.act.enum.includes('refund_gift'));
  assertEquals(schema.properties.act.enum.length, 5);
});

Deno.test(
  'refund: one read by the act key, the asker first as "you", Dev as hand-off',
  async () => {
    const { read, calls } = recordingReader([DEV, ME]);
    const t = createWhoCanTool({
      readApprovers: read,
      scope: { nonprofitId: ORG, userId: 'p-me' },
    });
    const result = await t.run({ act: 'refund_gift' }, CTX);
    assert(result.ok);
    assertEquals(calls, [{ nonprofitId: ORG, capabilityKey: 'finance.expense_approval' }]);
    const p = result.payload;
    assertEquals(p.act, 'refund_gift');
    assertEquals(p.philCanDoIt, false);
    assertEquals(p.askerCanDoIt, true);
    assertEquals(p.people, [
      { name: 'Rosa Diaz', role: 'owner', profileId: 'p-me', isAsker: true },
      { name: 'Dev Patel', role: 'admin', profileId: 'p-dev' },
    ]);
    assertEquals(p.handOffTo, [{ name: 'Dev Patel', profileId: 'p-dev' }]);
    assertEquals(p.more, 0);
    const callout = p.callout as PhilV3CalloutBlock;
    assertEquals(callout.tone, 'block');
    assertEquals(callout.reasonCode, 'refund_gift');
    assert(callout.body.includes('Dev Patel and you can refund it'));
    assertEquals(result.retrieved.length, 1);
    assertEquals(result.retrieved[0].citation, { kind: 'aggregate', read: 'who_can_do' });
    assert(result.retrieved[0].snippet.startsWith('refund_gift (Refund a gift): human only'));
  },
);

Deno.test('asker without approval rights: not named as you, everyone is a hand-off', async () => {
  const { read } = recordingReader([DEV]);
  const t = createWhoCanTool({ readApprovers: read, scope: { nonprofitId: ORG, userId: 'p-staff' } }); // prettier-ignore
  const result = await t.run({ act: 'send_payment' }, CTX);
  assert(result.ok);
  assertEquals(result.payload.askerCanDoIt, false);
  assertEquals(result.payload.handOffTo, [{ name: 'Dev Patel', profileId: 'p-dev' }]);
  assert(
    (result.payload.callout as PhilV3CalloutBlock).body.includes(' Dev Patel can send the payment'),
  );
});

Deno.test('no approvers: still refuses, names nobody, no hand-off', async () => {
  const t = createWhoCanTool({ readApprovers: recordingReader([]).read, scope: { nonprofitId: ORG, userId: 'p-me' } }); // prettier-ignore
  const result = await t.run({ act: 'delete_donor_record' }, CTX);
  assert(result.ok);
  assertEquals(result.payload.people, []);
  assertEquals(result.payload.handOffTo, []);
  assert((result.payload.callout as PhilV3CalloutBlock).body.includes('No one on the team'));
});

Deno.test(
  'more than six: six named, the rest counted, entries without a profile dropped',
  async () => {
    const many: ApproverListEntry[] = Array.from({ length: 9 }, (_, i) => ({ ...DEV, profileId: `p-${i}`, displayName: `Person ${i}` })); // prettier-ignore
    many.push({ ...DEV, profileId: '', displayName: 'Ghost' });
    const t = createWhoCanTool({ readApprovers: recordingReader(many).read, scope: { nonprofitId: ORG, userId: 'p-me' } }); // prettier-ignore
    const result = await t.run({ act: 'transfer_funds' }, CTX);
    assertEquals((result.payload.people as unknown[]).length, 6);
    assertEquals(result.payload.more, 3);
    assert(!JSON.stringify(result.payload).includes('Ghost'));
  },
);

Deno.test('refusals without a read: unknown act, no signed-in member', async () => {
  const { read, calls } = recordingReader([DEV]);
  const member = createWhoCanTool({ readApprovers: read, scope: { nonprofitId: ORG, userId: 'p-me' } }); // prettier-ignore
  const unknown = await member.run({ act: 'record_gift' }, CTX);
  assertEquals(unknown.ok, false);
  assertEquals(unknown.payload.error, 'unknown_act');
  const anon = createWhoCanTool({ readApprovers: read, scope: { nonprofitId: ORG, userId: null } }); // prettier-ignore
  const denied = await anon.run({ act: 'refund_gift' }, CTX);
  assertEquals(denied.ok, false);
  assertEquals(denied.payload.error, 'who_can_do_needs_member');
  assertEquals(denied.retrieved, []);
  assertEquals(calls.length, 0);
});

Deno.test('a failed read returns a bounded error, never the raw one', async () => {
  const t = createWhoCanTool({
    readApprovers: () => Promise.reject(new Error('relation secret_table does not exist')),
    scope: { nonprofitId: ORG, userId: 'p-me' },
  });
  const result = await t.run({ act: 'refund_gift' }, CTX);
  assertEquals(result.ok, false);
  assertEquals(result.payload, { error: 'who_can_do_unavailable' });
});

/** A scripted client: each table answers with fixed rows to any filter chain. */
function scriptedAdmin(rows: Record<string, unknown>): { admin: SupabaseClient; tables: string[] } {
  const tables: string[] = [];
  const answer = (table: string) => ({ data: rows[table] ?? null, error: null });
  const chain = (table: string): Record<string, unknown> => {
    const self: Record<string, unknown> = {};
    for (const verb of ['select', 'eq', 'neq', 'is']) self[verb] = () => self;
    self.maybeSingle = () => Promise.resolve(answer(table));
    self.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) =>
      Promise.resolve(answer(table)).then(ok, bad);
    return self;
  };
  const admin = {
    from: (table: string) => {
      tables.push(table);
      return chain(table);
    },
  } as unknown as SupabaseClient;
  return { admin, tables };
}

Deno.test('production reader: listApprovers puts the routed finance lead first', async () => {
  const { admin, tables } = scriptedAdmin({
    nonprofit_team: [
      { id: 't-own', profile_id: 'p-own', role: 'owner', operator_role: 'owner', status: 'active', job_title: null, profiles: { full_name: 'Rosa Diaz', first_name: 'Rosa' } }, // prettier-ignore
      { id: 't-dev', profile_id: 'p-dev', role: 'staff', operator_role: 'approver', status: 'active', job_title: 'Finance lead', profiles: [{ full_name: 'Dev Patel', first_name: 'Dev' }] }, // prettier-ignore
      { id: 't-op', profile_id: 'p-op', role: 'staff', operator_role: 'operator', status: 'active', job_title: null, profiles: { full_name: 'Sam Lee', first_name: 'Sam' } }, // prettier-ignore
    ],
    org_capability_routes: { capability_key: 'finance.expense_approval', approver_position_id: 'pos-fin', escalation_position_id: null, status: 'active' }, // prettier-ignore
    org_position_assignments: [
      { position_id: 'pos-fin', team_member_id: 't-dev', profile_id: 'p-dev', status: 'active', ended_at: null }, // prettier-ignore
    ],
  });
  const t = createWhoCanTool({ readApprovers: approverReaderFor(admin), scope: { nonprofitId: ORG, userId: 'p-op' } }); // prettier-ignore
  const result = await t.run({ act: 'refund_gift' }, CTX);
  assert(result.ok);
  assertEquals(tables.sort(), ['nonprofit_team', 'org_capability_routes', 'org_position_assignments']); // prettier-ignore
  assertEquals(result.payload.people, [
    { name: 'Dev Patel', role: 'approver', profileId: 'p-dev' },
    { name: 'Rosa Diaz', role: 'owner', profileId: 'p-own' },
  ]);
  assertEquals(result.payload.askerCanDoIt, false);
  assert(!JSON.stringify(result.payload).includes('Sam Lee'), 'an operator holds no approval rights'); // prettier-ignore
});
