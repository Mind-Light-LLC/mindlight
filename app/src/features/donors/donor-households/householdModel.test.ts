import { describe, it, expect } from 'vitest';
import {
  attributedTotal,
  buildDirectoryEntries,
  indexGifts,
  rollUpHousehold,
  sortEntries,
  toHouseholdDonor,
  type HouseholdDonor,
  type HouseholdInput,
  type HouseholdMemberInput,
  type RollupInput,
  type SoftCreditInput,
} from './householdModel';

const donor = (over: Partial<HouseholdDonor> & { id: string }): HouseholdDonor => ({
  name: over.id,
  email: `${over.id}@example.org`,
  totalGiven: 0,
  giftCount: 0,
  lastGift: null,
  donationIds: [],
  ...over,
});

const HOUSEHOLD: HouseholdInput = { id: 'h1', name: 'The Alvarez Family', primary_donor_key: 'a' };

const members: HouseholdMemberInput[] = [
  { id: 'm1', household_id: 'h1', donor_key: 'a', member_role: 'primary' },
  { id: 'm2', household_id: 'h1', donor_key: 'b', member_role: 'spouse' },
];

function makeInput(over: Partial<RollupInput> = {}): RollupInput {
  const donors = [
    donor({
      id: 'a',
      name: 'Ana',
      totalGiven: 300,
      giftCount: 2,
      lastGift: '2026-02-01',
      donationIds: ['g1', 'g2'],
    }),
    donor({
      id: 'b',
      name: 'Ben',
      totalGiven: 100,
      giftCount: 1,
      lastGift: '2026-03-01',
      donationIds: ['g3'],
    }),
  ];
  return {
    households: [HOUSEHOLD],
    members,
    softCredits: [],
    donorsByKey: new Map(donors.map((d) => [d.id, d])),
    gifts: indexGifts([
      { id: 'g1', amount: 200, received_date: '2026-01-01' },
      { id: 'g2', amount: 100, received_date: '2026-02-01' },
      { id: 'g3', amount: 100, received_date: '2026-03-01' },
      { id: 'g9', amount: 5000, received_date: '2026-04-01' },
    ]),
    ...over,
  };
}

describe('indexGifts', () => {
  it('prefers received_date over created_at, because created_at is the import day', () => {
    const gifts = indexGifts([
      { id: 'x', amount: '50', received_date: '2025-06-01', created_at: '2026-08-01' },
      { id: 'y', amount: 25, created_at: '2026-08-01' },
    ]);
    expect(gifts.get('x')).toEqual({ id: 'x', amount: 50, date: '2025-06-01' });
    expect(gifts.get('y')?.date).toBe('2026-08-01');
  });

  it('skips rows with no id and coerces a non-numeric amount to zero', () => {
    const gifts = indexGifts([{ amount: 10 }, { id: 'z', amount: 'not a number' }]);
    expect(gifts.size).toBe(1);
    expect(gifts.get('z')?.amount).toBe(0);
  });
});

describe('toHouseholdDonor', () => {
  it('coerces the untyped directory aggregate without inventing values', () => {
    const d = toHouseholdDonor({ id: 'a', totalGiven: '250.5', donationIds: ['g1', 42, null] });
    expect(d).toEqual({
      id: 'a',
      name: '',
      email: '',
      totalGiven: 250.5,
      giftCount: 0,
      lastGift: null,
      donationIds: ['g1'],
    });
  });
});

describe('rollUpHousehold', () => {
  it('sums each recorded gift once and takes the latest gift across members', () => {
    const h = rollUpHousehold(HOUSEHOLD, members, makeInput());
    expect(h.recordedTotal).toBe(400);
    expect(h.recordedGiftCount).toBe(3);
    expect(h.lastGiftAt).toBe('2026-03-01');
    expect(h.memberCount).toBe(2);
  });

  it('counts a gift ONCE when two member aggregates both claim it', () => {
    const donors = new Map([
      ['a', donor({ id: 'a', totalGiven: 200, donationIds: ['g1'] })],
      ['b', donor({ id: 'b', totalGiven: 200, donationIds: ['g1'] })],
    ]);
    const h = rollUpHousehold(HOUSEHOLD, members, makeInput({ donorsByKey: donors }));
    // Naively adding member totals would give 400. The union gives the truth.
    expect(h.recordedTotal).toBe(200);
    expect(h.recordedGiftCount).toBe(1);
  });

  it('sorts the primary member first, then spouse, then members', () => {
    const rows: HouseholdMemberInput[] = [
      { id: 'm3', household_id: 'h1', donor_key: 'c', member_role: 'member' },
      { id: 'm2', household_id: 'h1', donor_key: 'b', member_role: 'spouse' },
      { id: 'm1', household_id: 'h1', donor_key: 'a', member_role: 'primary' },
    ];
    const h = rollUpHousehold(HOUSEHOLD, rows, makeInput({ members: rows }));
    expect(h.members.map((m) => m.donorKey)).toEqual(['a', 'b', 'c']);
    expect(h.members[0].isPrimary).toBe(true);
  });

  it('keeps a member the directory cannot see, with a null donor rather than a zero', () => {
    const rows = [
      ...members,
      { id: 'm4', household_id: 'h1', donor_key: 'ghost', member_role: 'member' },
    ];
    const h = rollUpHousehold(HOUSEHOLD, rows, makeInput());
    expect(h.memberCount).toBe(3);
    expect(h.members.find((m) => m.donorKey === 'ghost')?.donor).toBeNull();
    expect(h.recordedTotal).toBe(400);
  });
});

describe('soft credits are attribution, never money', () => {
  const credit = (
    over: Partial<SoftCreditInput> & { id: string; donation_id: string; donor_key: string },
  ): SoftCreditInput => ({
    amount: null,
    credit_reason: 'matching_gift',
    ...over,
  });

  it('never adds a soft credit into recordedTotal', () => {
    const softCredits = [credit({ id: 's1', donation_id: 'g9', donor_key: 'a' })];
    const h = rollUpHousehold(HOUSEHOLD, members, makeInput({ softCredits }));
    expect(h.recordedTotal).toBe(400);
    expect(h.softCreditedTotal).toBe(5000);
    expect(attributedTotal(h)).toBe(5400);
  });

  it('adds nothing when the credited gift is one the household already records', () => {
    const softCredits = [credit({ id: 's1', donation_id: 'g1', donor_key: 'b' })];
    const h = rollUpHousehold(HOUSEHOLD, members, makeInput({ softCredits }));
    expect(h.softCreditedTotal).toBe(0);
    expect(h.softCreditCount).toBe(1);
    expect(h.alreadyCountedCreditCount).toBe(1);
    expect(attributedTotal(h)).toBe(400);
  });

  it('counts one outside gift once even when two members are credited for it', () => {
    const softCredits = [
      credit({ id: 's1', donation_id: 'g9', donor_key: 'a' }),
      credit({ id: 's2', donation_id: 'g9', donor_key: 'b' }),
    ];
    const h = rollUpHousehold(HOUSEHOLD, members, makeInput({ softCredits }));
    expect(h.softCreditedTotal).toBe(5000);
    expect(h.softCreditCount).toBe(2);
    expect(h.alreadyCountedCreditCount).toBe(1);
  });

  it('uses an explicit partial amount instead of the whole gift', () => {
    const softCredits = [credit({ id: 's1', donation_id: 'g9', donor_key: 'a', amount: 1200 })];
    const h = rollUpHousehold(HOUSEHOLD, members, makeInput({ softCredits }));
    expect(h.softCreditedTotal).toBe(1200);
  });

  it('reports an unknown amount rather than guessing when the gift is not loaded', () => {
    const softCredits = [credit({ id: 's1', donation_id: 'missing', donor_key: 'a' })];
    const h = rollUpHousehold(HOUSEHOLD, members, makeInput({ softCredits }));
    expect(h.softCreditedTotal).toBe(0);
    expect(h.unknownAmountCreditCount).toBe(1);
  });

  it('ignores a credit naming someone outside the household', () => {
    const softCredits = [credit({ id: 's1', donation_id: 'g9', donor_key: 'stranger' })];
    const h = rollUpHousehold(HOUSEHOLD, members, makeInput({ softCredits }));
    expect(h.softCreditCount).toBe(0);
    expect(h.softCreditedTotal).toBe(0);
  });
});

describe('buildDirectoryEntries', () => {
  const visible = [
    donor({ id: 'a', name: 'Ana', totalGiven: 300, donationIds: ['g1', 'g2'] }),
    donor({ id: 'b', name: 'Ben', totalGiven: 100, donationIds: ['g3'] }),
    donor({
      id: 'solo',
      name: 'Solo',
      totalGiven: 75,
      lastGift: '2026-05-01',
      donationIds: ['g9'],
    }),
  ];

  it('collapses household members into one entry and leaves others alone', () => {
    const entries = buildDirectoryEntries(visible, makeInput());
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ kind: 'household', key: 'h1' });
    expect(entries[1]).toMatchObject({ kind: 'donor', key: 'solo' });
  });

  it('rolls up the FULL membership even when a filter hides one member', () => {
    const onlyAna = [visible[0]];
    const entries = buildDirectoryEntries(onlyAna, makeInput());
    expect(entries).toHaveLength(1);
    const entry = entries[0];
    if (entry.kind !== 'household') throw new Error('expected a household entry');
    // Ben is filtered out of the visible list; his gift still belongs to the household.
    expect(entry.household.recordedTotal).toBe(400);
    expect(entry.household.memberCount).toBe(2);
  });

  it('falls back to a plain donor row when the membership names a missing household', () => {
    const entries = buildDirectoryEntries(visible, makeInput({ households: [] }));
    expect(entries.every((e) => e.kind === 'donor')).toBe(true);
    expect(entries).toHaveLength(3);
  });
});

describe('sortEntries', () => {
  it('sorts households and solo donors together on one scale', () => {
    const entries = buildDirectoryEntries(
      [
        donor({ id: 'a', name: 'Ana', donationIds: ['g1', 'g2'] }),
        donor({ id: 'b', name: 'Ben', donationIds: ['g3'] }),
        donor({ id: 'solo', name: 'Zed', totalGiven: 5000, lastGift: '2026-05-01' }),
      ],
      makeInput(),
    );
    expect(sortEntries(entries, 'total', 'desc').map((e) => e.key)).toEqual(['solo', 'h1']);
    expect(sortEntries(entries, 'total', 'asc').map((e) => e.key)).toEqual(['h1', 'solo']);
    expect(sortEntries(entries, 'name', 'asc').map((e) => e.key)).toEqual(['h1', 'solo']);
    expect(sortEntries(entries, 'last', 'desc').map((e) => e.key)).toEqual(['solo', 'h1']);
  });

  it('does not mutate the list it was given', () => {
    const entries = buildDirectoryEntries([donor({ id: 'solo' })], makeInput());
    const before = [...entries];
    sortEntries(entries, 'name', 'asc');
    expect(entries).toEqual(before);
  });
});
