/**
 * The human-only refusal callout: tone `block`, the fixed reason, who can by
 * name with "you" for the asker, where, and a block that survives the wire
 * validator. No `any`. No em dashes.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import { validateBlock } from '../blocks.io.ts';
import { CALLOUT_HANDOFF_CAPS } from '../blocksActivity.io.ts';
import type { PhilV3Block, PhilV3CalloutBlock } from '../envelope.ts';
import { HUMAN_ONLY_ACTS } from './humanOnlyActs.ts';
import {
  HUMAN_ONLY_MAX_NAMED,
  humanOnlyBody,
  humanOnlyCallout,
  type HumanOnlyPerson,
  namesPhrase,
  roleLabel,
} from './humanOnlyCallout.ts';

const REFUND = HUMAN_ONLY_ACTS.refund_gift;
const DEV: HumanOnlyPerson = { name: 'Dev Patel', role: 'admin', profileId: 'p-dev', isAsker: false }; // prettier-ignore
const ME: HumanOnlyPerson = { name: 'Rosa Diaz', role: 'owner', profileId: 'p-me', isAsker: true }; // prettier-ignore
const ANA: HumanOnlyPerson = { name: 'Ana Ruiz', role: 'approver', profileId: 'p-ana', isAsker: false }; // prettier-ignore

Deno.test('the mockup line: Dev Patel and you can refund it', () => {
  const block = humanOnlyCallout(REFUND, [ME, DEV]);
  assertEquals(block.kind, 'callout');
  assertEquals(block.tone, 'block');
  assertEquals(block.title, "Phil can't send refunds");
  assertEquals(
    block.body,
    'Moving money back to a donor is only for people. Dev Patel and you can refund it ' +
      'where the gift was paid, such as Stripe.',
  );
  assertEquals(block.reasonCode, 'refund_gift');
  assertEquals(block.where, REFUND.where);
  assertEquals(block.who, [
    { name: 'Rosa Diaz', profileId: 'p-me', role: 'Owner' },
    { name: 'Dev Patel', profileId: 'p-dev', role: 'Admin' },
  ]);
});

Deno.test('the asker alone reads "You can"', () => {
  assertEquals(
    humanOnlyBody(HUMAN_ONLY_ACTS.send_payment, [ME], 0),
    'Paying a vendor, grantee or anyone else is only for people. You can send the payment ' +
      'in your bank or bill pay.',
  );
});

Deno.test('nobody with approval rights says so and points to Settings > Team', () => {
  const block = humanOnlyCallout(REFUND, []);
  assertEquals(block.who, undefined);
  assert(block.body.startsWith(REFUND.reason));
  assert(block.body.includes('No one on the team holds approval rights for this yet.'));
  assert(block.body.includes('Settings > Team'));
});

Deno.test('names: commas, "and", and a count past the cap', () => {
  assertEquals(namesPhrase([DEV], 0), 'Dev Patel');
  assertEquals(namesPhrase([ANA, DEV], 0), 'Ana Ruiz and Dev Patel');
  assertEquals(namesPhrase([ME, ANA, DEV], 0), 'Ana Ruiz, Dev Patel and you');
  assertEquals(namesPhrase([DEV], 1), 'Dev Patel and 1 other');
  assertEquals(namesPhrase([DEV], 3), 'Dev Patel and 3 others');
  assertEquals(namesPhrase([], 0), '');
});

Deno.test('more people than the cap: the block names six and counts the rest', () => {
  const many: HumanOnlyPerson[] = Array.from({ length: 8 }, (_, i) => ({
    name: `Person ${i + 1}`,
    role: 'approver',
    profileId: `p-${i + 1}`,
    isAsker: false,
  }));
  const block = humanOnlyCallout(REFUND, many, 1);
  assertEquals(block.who?.length, HUMAN_ONLY_MAX_NAMED);
  assertEquals(HUMAN_ONLY_MAX_NAMED, CALLOUT_HANDOFF_CAPS.maxWho);
  assert(block.body.includes('Person 6 and 3 others can refund it'));
});

Deno.test('role labels', () => {
  assertEquals(roleLabel('owner'), 'Owner');
  assertEquals(roleLabel(' ADMIN '), 'Admin');
  assertEquals(roleLabel('approver'), 'Approver');
  assertEquals(roleLabel('finance_lead'), 'Finance lead');
  assertEquals(roleLabel(''), '');
  const block = humanOnlyCallout(REFUND, [{ ...DEV, role: '' }]);
  assertEquals(block.who, [{ name: 'Dev Patel', profileId: 'p-dev' }]);
});

Deno.test('the block survives the wire validator with its hand-off fields', () => {
  const kept = validateBlock(humanOnlyCallout(REFUND, [ME, DEV]) as PhilV3Block);
  assert(kept !== null);
  const callout = kept as PhilV3CalloutBlock;
  assertEquals(callout.tone, 'block');
  assertEquals(callout.reasonCode, 'refund_gift');
  assertEquals(
    callout.who?.map((p) => p.name),
    ['Rosa Diaz', 'Dev Patel'],
  );
  assertEquals(callout.where, REFUND.where);
});
