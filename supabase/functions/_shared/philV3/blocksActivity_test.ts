import { assert, assertEquals } from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import {
  ACTIVITY_CAPS,
  boundActivityBlock,
  boundCalloutHandoff,
  CALLOUT_HANDOFF_CAPS,
  CALLOUT_REASON_CODE_RE,
  validateActivityBlock,
} from './blocksActivity.io.ts';
import type { PhilV3ActivityBlock, PhilV3CalloutBlock } from './envelope.ts';
import type { PhilV3Citation } from './citation.ts';

const CITATION: PhilV3Citation = { kind: 'grant_application', applicationId: 'app-1' };

function activity(overrides: Partial<PhilV3ActivityBlock> = {}): PhilV3ActivityBlock {
  return {
    kind: 'activity',
    person: { name: 'Maria Reyes', role: 'Grants manager', initials: 'MR', profileId: 'p-1' },
    span: { label: 'Since Monday', since: '2026-12-07T08:00:00Z', until: '2026-12-09T18:00:00Z' },
    items: [
      {
        at: '2026-12-08T17:05:00Z',
        verb: 'edited',
        object: 'Hartwell application budget narrative',
        workspace: 'grants',
        by: 'person',
        changes: [{ field: 'Request amount', before: '$40,000', after: '$45,000' }],
        record: {
          entityType: 'grant_application',
          entityId: 'app-1',
          sourceRowId: 'audit-9',
          label: 'Hartwell application',
        },
      },
    ],
    footnote: 'From the audit log.',
    citations: [CITATION],
    ...overrides,
  };
}

Deno.test(
  'ACTIVITY_CAPS and CALLOUT_HANDOFF_CAPS | pinned numbers (client mirror pins the same)',
  () => {
    assertEquals(ACTIVITY_CAPS.maxItems, 40);
    assertEquals(ACTIVITY_CAPS.maxChangesPerItem, 4);
    assertEquals(ACTIVITY_CAPS.objectMax, 160);
    assertEquals(ACTIVITY_CAPS.changeValueMax, 200);
    assertEquals(ACTIVITY_CAPS.maxCitations, 8);
    assertEquals(CALLOUT_HANDOFF_CAPS.maxWho, 6);
    assertEquals(CALLOUT_HANDOFF_CAPS.whereMax, 80);
    assertEquals(CALLOUT_HANDOFF_CAPS.reasonCodeMax, 40);
  },
);

Deno.test('validateActivityBlock | a well-formed block passes through unchanged', () => {
  const block = activity();
  assertEquals(validateActivityBlock(block), block);
});

Deno.test('validateActivityBlock | drops a block with no person name or no usable item', () => {
  assertEquals(validateActivityBlock(activity({ person: { name: '   ' } })), null);
  assertEquals(validateActivityBlock(activity({ items: [] })), null);
  const noTime = activity({ items: [{ at: 'not a date', verb: 'edited', object: 'Budget' }] });
  assertEquals(validateActivityBlock(noTime), null);
  assertEquals(validateActivityBlock(null as unknown as PhilV3ActivityBlock), null);
});

Deno.test('validateActivityBlock | oversize values are clamped and lists capped', () => {
  const item = { at: '2026-12-08T17:05:00Z', verb: 'v'.repeat(500), object: 'o'.repeat(500) };
  const block = activity({
    person: { name: 'n'.repeat(500), initials: 'ABCDEF' },
    items: Array.from({ length: ACTIVITY_CAPS.maxItems + 10 }, () => ({
      ...item,
      note: 'x'.repeat(5000),
      changes: Array.from({ length: 9 }, (_, i) => ({ field: `f${i}`, after: 'y'.repeat(900) })),
    })),
    footnote: 'z'.repeat(5000),
    citations: Array.from({ length: 20 }, () => CITATION),
  });
  const out = validateActivityBlock(block);
  assert(out);
  assertEquals(out.person.name.length, ACTIVITY_CAPS.personNameMax);
  assertEquals(out.person.initials, 'ABC');
  assertEquals(out.items.length, ACTIVITY_CAPS.maxItems);
  const first = out.items[0];
  assertEquals(first.verb.length, ACTIVITY_CAPS.verbMax);
  assertEquals(first.object.length, ACTIVITY_CAPS.objectMax);
  assertEquals(first.note?.length, ACTIVITY_CAPS.noteMax);
  assertEquals(first.changes?.length, ACTIVITY_CAPS.maxChangesPerItem);
  assertEquals(first.changes?.[0].after?.length, ACTIVITY_CAPS.changeValueMax);
  assertEquals(out.footnote?.length, ACTIVITY_CAPS.footnoteMax);
  assertEquals(out.citations?.length, ACTIVITY_CAPS.maxCitations);
});

Deno.test('validateActivityBlock | malformed parts drop without dropping the item', () => {
  const block = activity({
    items: [
      {
        at: '2026-12-08T17:05:00Z',
        verb: 'approved',
        object: 'Q4 report',
        by: 'robot' as unknown as 'phil',
        changes: [{ field: '' }, { field: 'Status', before: null, after: 7 as unknown as string }],
        record: { entityType: 'grant_application', entityId: '' },
      },
    ],
    span: { label: '', since: 'yesterday' },
    citations: [{ kind: 'nope' } as unknown as PhilV3Citation],
  });
  const out = validateActivityBlock(block);
  assert(out);
  const item = out.items[0];
  assertEquals(item.by, undefined);
  assertEquals(item.changes, [{ field: 'Status', before: null }]);
  assertEquals(item.record, undefined);
  assertEquals(out.span, undefined);
  assertEquals(out.citations, undefined);
});

Deno.test('boundActivityBlock | always returns a bounded block, even an unusable one', () => {
  const out = boundActivityBlock({ kind: 'activity' } as unknown as PhilV3ActivityBlock);
  assertEquals(out, { kind: 'activity', person: { name: '' }, items: [] });
});

Deno.test('boundCalloutHandoff | keeps bounded who, where and a machine reason code', () => {
  const source: PhilV3CalloutBlock = {
    kind: 'callout',
    tone: 'block',
    body: 'Phil cannot send refunds.',
    who: [
      { name: 'Dana Lee', role: 'Finance director', profileId: 'p-2' },
      { name: '' },
      ...Array.from({ length: 10 }, () => ({ name: 'n'.repeat(300), role: 'r'.repeat(300) })),
    ],
    where: 'in Stripe' + ' '.repeat(2) + 'w'.repeat(200),
    reasonCode: 'refund_gift',
  };
  const target: PhilV3CalloutBlock = { kind: 'callout', tone: 'block', body: source.body };
  boundCalloutHandoff(source, target);
  assertEquals(target.who?.length, CALLOUT_HANDOFF_CAPS.maxWho);
  assertEquals(target.who?.[0], { name: 'Dana Lee', role: 'Finance director', profileId: 'p-2' });
  assertEquals(target.who?.[1].name.length, CALLOUT_HANDOFF_CAPS.whoNameMax);
  assertEquals(target.where?.length, CALLOUT_HANDOFF_CAPS.whereMax);
  assertEquals(target.reasonCode, 'refund_gift');
});

Deno.test(
  'boundCalloutHandoff | an old callout gains nothing and a free-text reason is dropped',
  () => {
    const old: PhilV3CalloutBlock = { kind: 'callout', tone: 'info', body: 'Reporting due.' };
    const target: PhilV3CalloutBlock = { ...old };
    boundCalloutHandoff(old, target);
    assertEquals(target, old);
    const prose: PhilV3CalloutBlock = { ...old, reasonCode: 'Because Stripe said so' };
    const target2: PhilV3CalloutBlock = { ...old };
    boundCalloutHandoff(prose, target2);
    assertEquals(target2.reasonCode, undefined);
    assert(!CALLOUT_REASON_CODE_RE.test('Refund'));
  },
);
