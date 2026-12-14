/**
 * The human-only acts table: the default list (decision #13 plus the open
 * default), one fixed line per act, routable capability keys, and ids that pass
 * the callout reason-code check. No `any`. No em dashes.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import { CALLOUT_HANDOFF_CAPS, CALLOUT_REASON_CODE_RE } from '../blocksActivity.io.ts';
import {
  HUMAN_ONLY_ACT_IDS,
  HUMAN_ONLY_ACTS,
  humanOnlyAct,
  humanOnlyActSummary,
  isHumanOnlyActId,
} from './humanOnlyActs.ts';

/** Keys an org can route in Settings > Team (`ROUTED_CAPABILITIES` on the web). */
const ROUTABLE_KEYS = new Set([
  'finance.expense_approval',
  'finance.reporting',
  'grants.submission',
  'grants.reporting',
  'donors.outreach',
  'donors.record',
  'volunteers.approvals',
  'campaigns.publish',
  'team.members.manage',
]);

Deno.test(
  'default list: refunds, moving money, payments, deleting donor or financial records',
  () => {
    assertEquals(
      [...HUMAN_ONLY_ACT_IDS],
      [
        'refund_gift',
        'transfer_funds',
        'send_payment',
        'delete_donor_record',
        'delete_financial_record',
      ],
    );
  },
);

Deno.test('every act is complete, short, routable and a valid reason code', () => {
  for (const id of HUMAN_ONLY_ACT_IDS) {
    const act = HUMAN_ONLY_ACTS[id];
    assertEquals(act.id, id);
    assert(CALLOUT_REASON_CODE_RE.test(act.id), `${id} is a machine key`);
    assert(ROUTABLE_KEYS.has(act.capabilityKey), `${id} routes by a key the org can set`);
    for (const value of [act.label, act.title, act.reason, act.verb, act.where]) {
      assert(value.trim().length > 0, `${id} has no empty text`);
      assert(!value.includes(String.fromCharCode(0x2014)), `${id} has no em dash`);
    }
    assert(act.where.length <= CALLOUT_HANDOFF_CAPS.whereMax, `${id} where fits the wire cap`);
    assert(act.reason.endsWith('.'), `${id} reason is one sentence`);
  }
});

Deno.test('refunds are human only, done where the gift was paid', () => {
  const refund = humanOnlyAct('refund_gift');
  assert(refund !== null);
  assertEquals(refund.title, "Phil can't send refunds");
  assertEquals(refund.reason, 'Moving money back to a donor is only for people.');
  assert(refund.where.includes('Stripe'));
});

Deno.test('lookup accepts only listed ids', () => {
  assert(isHumanOnlyActId('send_payment'));
  assert(isHumanOnlyActId(' send_payment '));
  assertEquals(humanOnlyAct(' send_payment ')?.id, 'send_payment');
  assertEquals(isHumanOnlyActId('record_gift'), false);
  assertEquals(isHumanOnlyActId(42), false);
  assertEquals(humanOnlyAct(undefined), null);
  assertEquals(humanOnlyAct('Refund_Gift'), null);
});

Deno.test('summary names every act with its label', () => {
  const summary = humanOnlyActSummary();
  for (const id of HUMAN_ONLY_ACT_IDS) {
    assert(summary.includes(`${id} (${HUMAN_ONLY_ACTS[id].label})`));
  }
});
