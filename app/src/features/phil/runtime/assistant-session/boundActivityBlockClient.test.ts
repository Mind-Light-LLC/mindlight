import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_CAPS_CLIENT,
  CALLOUT_HANDOFF_CAPS_CLIENT,
  boundActivityBlockClient,
} from './boundActivityBlockClient';
import { boundBlocksClient } from './boundBlocksClient';
import type {
  PhilActivityBlock,
  PhilBlock,
  PhilCalloutBlock,
  PhilCitation,
} from '@/types/philEnvelope';

/**
 * The Edge numbers from `supabase/functions/_shared/philV3/blocksActivity.io.ts`,
 * duplicated on purpose (no cross-runtime import). The Edge test pins the same
 * values, so a one-sided change fails one of the two.
 */
const DOCUMENTED_ACTIVITY_CAPS = {
  maxItems: 40,
  personNameMax: 80,
  personRoleMax: 80,
  initialsMax: 3,
  idMax: 64,
  spanLabelMax: 80,
  isoMax: 40,
  verbMax: 40,
  objectMax: 160,
  workspaceMax: 40,
  noteMax: 280,
  maxChangesPerItem: 4,
  changeFieldMax: 60,
  changeValueMax: 200,
  entityTypeMax: 40,
  recordLabelMax: 120,
  footnoteMax: 280,
  maxCitations: 8,
};

const DOCUMENTED_CALLOUT_HANDOFF_CAPS = {
  maxWho: 6,
  whoNameMax: 80,
  whoRoleMax: 80,
  idMax: 64,
  whereMax: 80,
  reasonCodeMax: 40,
};

const CITATION: PhilCitation = { kind: 'grant_application', applicationId: 'app-1' };

const ACTIVITY: PhilActivityBlock = {
  kind: 'activity',
  person: { name: 'Maria Reyes', role: 'Grants manager', initials: 'MR' },
  span: { label: 'Since Monday', since: '2026-12-07T08:00:00Z' },
  items: [
    {
      at: '2026-12-08T17:05:00Z',
      verb: 'edited',
      object: 'Hartwell application budget narrative',
      by: 'phil',
      changes: [{ field: 'Request amount', before: '$40,000', after: '$45,000' }],
      record: { entityType: 'grant_application', entityId: 'app-1', sourceRowId: 'audit-9' },
    },
  ],
  citations: [CITATION],
};

describe('boundActivityBlockClient caps', () => {
  it('mirrors the Edge activity and callout hand-off caps exactly', () => {
    expect({ ...ACTIVITY_CAPS_CLIENT }).toEqual(DOCUMENTED_ACTIVITY_CAPS);
    expect({ ...CALLOUT_HANDOFF_CAPS_CLIENT }).toEqual(DOCUMENTED_CALLOUT_HANDOFF_CAPS);
  });
});

describe('boundActivityBlockClient', () => {
  it('keeps a well-formed block unchanged', () => {
    expect(boundActivityBlockClient(ACTIVITY)).toEqual(ACTIVITY);
  });

  it('drops a block with no person or no usable item', () => {
    expect(boundActivityBlockClient({ ...ACTIVITY, person: { name: '' } })).toBeNull();
    expect(
      boundActivityBlockClient({
        ...ACTIVITY,
        items: [{ at: 'whenever', verb: 'edited', object: 'Budget' }],
      }),
    ).toBeNull();
  });

  it('clamps oversize values and caps every list', () => {
    const out = boundActivityBlockClient({
      ...ACTIVITY,
      items: Array.from({ length: 60 }, () => ({
        ...ACTIVITY.items[0],
        object: 'o'.repeat(900),
        changes: Array.from({ length: 9 }, (_, i) => ({ field: `f${i}`, after: 'y'.repeat(900) })),
      })),
      footnote: 'z'.repeat(900),
      citations: Array.from({ length: 20 }, () => CITATION),
    });
    expect(out?.items).toHaveLength(ACTIVITY_CAPS_CLIENT.maxItems);
    expect(out?.items[0]?.object).toHaveLength(ACTIVITY_CAPS_CLIENT.objectMax);
    expect(out?.items[0]?.changes).toHaveLength(ACTIVITY_CAPS_CLIENT.maxChangesPerItem);
    expect(out?.items[0]?.changes?.[0]?.after).toHaveLength(ACTIVITY_CAPS_CLIENT.changeValueMax);
    expect(out?.footnote).toHaveLength(ACTIVITY_CAPS_CLIENT.footnoteMax);
    expect(out?.citations).toHaveLength(ACTIVITY_CAPS_CLIENT.maxCitations);
  });
});

describe('boundBlocksClient with the thread contracts', () => {
  it('passes an activity block and drops an empty one', () => {
    const empty = { ...ACTIVITY, items: [] };
    expect(boundBlocksClient([ACTIVITY, empty])).toEqual([ACTIVITY]);
  });

  it('leaves an old callout payload exactly as it was', () => {
    const old: PhilCalloutBlock = { kind: 'callout', tone: 'info', body: 'Reporting due.' };
    expect(boundBlocksClient([old])).toEqual([old]);
  });

  it('bounds the hand-off fields of a block-tone callout', () => {
    const callout = {
      kind: 'callout',
      tone: 'block',
      body: 'Refunds are done by someone with approval rights.',
      who: [
        { name: 'Dana Lee', role: 'Finance director' },
        { role: 'no name' },
        ...Array.from({ length: 10 }, () => ({ name: 'n'.repeat(300) })),
      ],
      where: 'w'.repeat(300),
      reasonCode: 'Not A Code',
    } as unknown as PhilBlock;
    const [out] = boundBlocksClient([callout]) as PhilCalloutBlock[];
    expect(out?.tone).toBe('block');
    expect(out?.who).toHaveLength(CALLOUT_HANDOFF_CAPS_CLIENT.maxWho);
    expect(out?.who?.[0]).toEqual({ name: 'Dana Lee', role: 'Finance director' });
    expect(out?.who?.[1]?.name).toHaveLength(CALLOUT_HANDOFF_CAPS_CLIENT.whoNameMax);
    expect(out?.where).toHaveLength(CALLOUT_HANDOFF_CAPS_CLIENT.whereMax);
    expect(out && 'reasonCode' in out).toBe(false);
  });
});
