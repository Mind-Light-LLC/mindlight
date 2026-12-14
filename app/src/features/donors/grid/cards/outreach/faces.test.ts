import { describe, expect, it } from 'vitest';
import type {
  OutreachActivityItem,
  OutreachApprovalItem,
} from '../../../donor-outreach-log/outreachModel';
import type { AttentionDonor } from '../../../donor-attention/attentionSignals';
import type { CardOutreach, CardRead, DonorPeople } from '../../data/DonorCardData';
import {
  NONE_TO_THANK,
  NO_RATES,
  OUTREACH_EMPTY,
  SENT_FAILED,
  SENT_NOTE,
  WAITING_FAILED,
  WAITING_ON_LEADER,
  WAITING_ON_YOU,
  automationsFace,
  outreachFace,
  thanksFace,
} from './faces';

const AS_OF = new Date('2026-11-10T12:00:00Z');
const leader = { canApprove: true, asOf: AS_OF };
const staff = { canApprove: false, asOf: AS_OF };

function draft(id: string, over: Partial<OutreachApprovalItem> = {}): OutreachApprovalItem {
  return {
    id,
    kind: 'stewardship',
    kindLabel: 'Donor stewardship note',
    recipient: `${id}@example.org`,
    subject: `Thank you, ${id}`,
    title: 'Outreach draft',
    recipientCount: null,
    audienceLabel: null,
    entityVersion: 1,
    createdAt: '2026-11-07T12:00:00Z',
    origin: null,
    ...over,
  };
}

const sentItem = (id: string): OutreachActivityItem => ({
  id,
  status: 'sent',
  statusLabel: 'Sent',
  occurredAt: '2026-11-08T12:00:00Z',
  actorName: null,
  isAgent: false,
});

function read<T>(items: T[], over: Partial<CardRead<T>> = {}): CardRead<T> {
  return { items, loading: false, error: null, ...over };
}

/** Two drafts wait on approval; two sends sit in the newest activity entries. */
function outreach(
  waiting: CardRead<OutreachApprovalItem> = read([draft('ada'), draft('bo')]),
  sent: CardRead<OutreachActivityItem> = read([sentItem('s1'), sentItem('s2')]),
): CardOutreach {
  return { waiting, sent };
}

describe('outreachFace', () => {
  it('counts the drafts waiting on approval and flags who they wait on', () => {
    expect(outreachFace(outreach(), '1x1', leader)).toMatchObject({
      state: 'ready',
      value: 2,
      line: 'drafts waiting on approval',
      flag: WAITING_ON_YOU,
      stats: [],
      rows: [],
      hidden: 0,
      notes: [],
    });
    expect(outreachFace(outreach(), '1x1', staff).flag).toBe(WAITING_ON_LEADER);
    const one = outreachFace(outreach(read([draft('ada')])), '1x1', leader);
    expect(one.line).toBe('draft waiting on approval');
  });

  it('adds recent sends with their limit when wide, and names the rates nobody records', () => {
    const wide = outreachFace(outreach(), 'wide', leader);
    expect(wide.stats).toEqual([{ value: 2, label: 'sent recently' }]);
    expect(wide.notes).toEqual([SENT_NOTE, NO_RATES]);
    expect(wide.rows).toEqual([]);
  });

  it('lists the first drafts on a tall or large face, with their age, and counts the rest', () => {
    const six = read(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => draft(id)));
    const large = outreachFace(outreach(six), 'large', leader);
    expect(large.rows).toHaveLength(4);
    expect(large.rows[0]).toEqual({ id: 'a', title: 'Thank you, a', detail: '3d ago' });
    expect(large).toMatchObject({ listLabel: 'Drafts waiting on approval', hidden: 2 });
    const bare = read([draft('x', { subject: null, createdAt: null })]);
    expect(outreachFace(outreach(bare), 'tall', leader).rows).toEqual([
      { id: 'x', title: 'Outreach draft', detail: null },
    ]);
  });

  it('draws nothing waiting as a real zero while sends are on record', () => {
    expect(outreachFace(outreach(read([])), 'wide', leader)).toMatchObject({
      state: 'ready',
      value: 0,
      line: 'Nothing is waiting on approval.',
      flag: null,
      stats: [{ value: 2, label: 'sent recently' }],
    });
  });

  it('holds no number while loading, after a failed read, or with nothing recorded', () => {
    const faces = [
      outreachFace(outreach(read([], { error: 'down' })), 'large', leader),
      outreachFace(outreach(read([], { loading: true })), 'large', leader),
      outreachFace(outreach(read([]), read([], { loading: true })), 'large', leader),
      outreachFace(outreach(read([]), read([])), 'large', leader),
    ];
    expect(faces.map((face) => face.state)).toEqual(['error', 'loading', 'loading', 'empty']);
    for (const face of faces) {
      expect(face).toMatchObject({ value: null, flag: null, stats: [], rows: [], notes: [] });
    }
    expect(faces[0].line).toBe(WAITING_FAILED);
    expect(faces[3].line).toBe(OUTREACH_EMPTY);
  });

  it('keeps the drafts when sends fail to load, and says the sends are missing', () => {
    const face = outreachFace(outreach(undefined, read([], { error: 'down' })), 'wide', leader);
    expect(face).toMatchObject({ state: 'ready', value: 2, stats: [] });
    expect(face.notes).toEqual([SENT_FAILED, NO_RATES]);
  });

  it('never carries a rate', () => {
    const text = JSON.stringify(outreachFace(outreach(), 'large', leader));
    expect(text).not.toMatch(/\d+\s*%/);
    expect(text).not.toMatch(/\d+\s*(opens?|clicks?|repl(y|ies))\b/i);
  });
});

const giver = (id: string): AttentionDonor => ({
  id,
  name: id,
  daysSinceLastGift: 3,
  readiness: null,
});

function people(open: string[], over: Partial<DonorPeople> = {}): DonorPeople {
  return {
    donors: [],
    loading: false,
    error: null,
    contactsTruncated: false,
    giftsOnRecord: 3,
    cadenceDays: 90,
    thankYous: open.map(giver),
    thankYousOpen: open.map(giver),
    lapsing: [],
    lapsingTotal: 0,
    rising: [],
    newDonors: [],
    week: { gifts: 0, amount: 0 },
    retention: { rate: null, year: null },
    ...over,
  };
}

describe('thanksFace', () => {
  it("counts Today's open thank-yous, worded as thanked in Mind Light", () => {
    expect(thanksFace(people(['ada', 'bo']), 3)).toMatchObject({
      state: 'ready',
      value: 2,
      line: 'recent givers not yet thanked in Mind Light',
      flag: WAITING_ON_YOU,
    });
    expect(thanksFace(people(['ada']), 3).line).toBe('recent giver not yet thanked in Mind Light');
  });

  it('draws nobody to thank as a real zero', () => {
    expect(thanksFace(people([]), 3)).toMatchObject({
      state: 'ready',
      value: 0,
      line: NONE_TO_THANK,
      flag: null,
    });
  });

  it('is empty with no gift rows, and keeps its count through a failed contacts read', () => {
    expect(thanksFace(people([]), 0)).toMatchObject({
      state: 'empty',
      value: null,
      line: 'No gifts are recorded yet, so no gift is waiting on a thank-you.',
    });
    const contactsDown = people(['ada'], { error: 'timeout', loading: true });
    expect(thanksFace(contactsDown, 3)).toMatchObject({ state: 'ready', value: 1 });
  });
});

describe('automationsFace', () => {
  const fromRule = (id: string, label: string) =>
    draft(id, { origin: { kind: 'automation', label } });
  const mixed = read([
    fromRule('a', 'First gifts'),
    draft('b', { origin: { kind: 'chat', label: 'your chat' } }),
    fromRule('c', 'Gifts of $500 or more'),
  ]);

  it('counts only the drafts that name the rule that made them', () => {
    expect(automationsFace(outreach(mixed), 3, '1x1', leader)).toMatchObject({
      state: 'ready',
      value: 2,
      line: 'drafts from your rules, waiting on approval',
      flag: WAITING_ON_YOU,
      rows: [],
    });
    expect(automationsFace(outreach(mixed), 3, '1x1', staff).flag).toBe(WAITING_ON_LEADER);
  });

  it('lists them by rule when wide, and counts the rest', () => {
    const many = read(['a', 'b', 'c', 'd'].map((id) => fromRule(id, `Rule ${id}`)));
    const wide = automationsFace(outreach(many), 3, 'wide', leader);
    expect(wide.rows.map((row) => row.detail)).toEqual(['Rule a', 'Rule b', 'Rule c']);
    expect(wide).toMatchObject({ listLabel: 'Drafts from your rules', hidden: 1 });
  });

  it('draws nothing from the rules as a real zero', () => {
    expect(automationsFace(outreach(read([draft('b')])), 3, 'wide', leader)).toMatchObject({
      state: 'ready',
      value: 0,
      line: 'Nothing from your rules is waiting on approval.',
      flag: null,
      rows: [],
    });
  });

  it('holds no number while loading, after a failed read, or with no gifts to match', () => {
    const faces = [
      automationsFace(outreach(read([], { error: 'down' })), 3, 'wide', leader),
      automationsFace(outreach(read([], { loading: true })), 3, 'wide', leader),
      automationsFace(outreach(mixed), 0, 'wide', leader),
    ];
    expect(faces.map((face) => [face.state, face.value])).toEqual([
      ['error', null],
      ['loading', null],
      ['empty', null],
    ]);
    expect(faces[2].line).toBe('No gifts are recorded yet, so your rules have nobody to act on.');
  });
});
