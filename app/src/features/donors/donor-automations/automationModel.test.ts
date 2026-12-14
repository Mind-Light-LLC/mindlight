import { describe, it, expect } from 'vitest';
import {
  aggregateAutomationDonors,
  describeLastChecked,
  matchRule,
  newMatches,
  type AutomationDonor,
  type MatchContext,
} from './automationModel';
import { describeRule, readTriggerValue, TRIGGER_CATALOG } from './automationCatalog';

const NOW = new Date('2026-08-05T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

/** An ISO date `daysAgo` before NOW. */
const ago = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * DAY).toISOString();

const ctx: MatchContext = { now: NOW, orgCadenceDays: 90 };

function rule(
  trigger_kind: 'first_gift' | 'gift_at_or_above' | 'gone_quiet' | 'gift_anniversary',
  trigger_config: Record<string, unknown> = {},
  fired_keys: string[] = [],
) {
  return { trigger_kind, trigger_config, fired_keys };
}

describe('aggregateAutomationDonors', () => {
  it('groups by normalized email so casing never splits one human', () => {
    const donors = aggregateAutomationDonors([
      {
        donor_email: 'Jane@Example.org',
        donor_name: 'Jane Doe',
        amount: '100',
        received_date: ago(200),
      },
      {
        donor_email: ' jane@example.org ',
        donor_name: 'Jane Doe',
        amount: 250,
        received_date: ago(20),
      },
    ]);
    expect(donors).toHaveLength(1);
    expect(donors[0].key).toBe('jane@example.org');
    expect(donors[0].giftCount).toBe(2);
    expect(donors[0].lastGiftAmount).toBe(250);
  });

  it('falls back to a name key when there is no email', () => {
    const donors = aggregateAutomationDonors([
      { donor_name: 'Sam Rivera', amount: 50, received_date: ago(5) },
    ]);
    expect(donors[0].key).toBe('name:sam rivera');
  });

  it('prefers received_date over created_at, because created_at is the import day', () => {
    const donors = aggregateAutomationDonors([
      { donor_email: 'a@b.org', amount: 10, received_date: ago(400), created_at: ago(2) },
    ]);
    expect(donors[0].firstGiftDate).toBe(ago(400));
  });

  it('ignores rows that are not objects', () => {
    expect(aggregateAutomationDonors([null, undefined, 'nope', 7])).toEqual([]);
  });
});

describe('matchRule — first_gift', () => {
  const donations = [
    { donor_email: 'new@org.test', donor_name: 'New Donor', amount: 75, received_date: ago(10) },
  ];

  it('matches a single recent gift', () => {
    const matches = matchRule(
      rule('first_gift', { withinDays: 30 }),
      aggregateAutomationDonors(donations),
      ctx,
    );
    expect(matches).toHaveLength(1);
    expect(matches[0].firedKey).toBe('new@org.test::first_gift');
    expect(matches[0].reason).toContain('First gift of $75');
  });

  it('does not match once the donor has given twice', () => {
    const donors = aggregateAutomationDonors([
      ...donations,
      { donor_email: 'new@org.test', amount: 40, received_date: ago(3) },
    ]);
    expect(matchRule(rule('first_gift', { withinDays: 30 }), donors, ctx)).toHaveLength(0);
  });

  it('does not match a first gift older than the window', () => {
    const donors = aggregateAutomationDonors([
      { donor_email: 'old@org.test', amount: 75, received_date: ago(120) },
    ]);
    expect(matchRule(rule('first_gift', { withinDays: 30 }), donors, ctx)).toHaveLength(0);
  });
});

describe('matchRule — gift_at_or_above', () => {
  const donors = aggregateAutomationDonors([
    { donor_email: 'big@org.test', donor_name: 'Big Giver', amount: 200, received_date: ago(300) },
    { donor_email: 'big@org.test', amount: 750, received_date: ago(30) },
    { donor_email: 'small@org.test', amount: 25, received_date: ago(10) },
  ]);

  it('matches the donor whose gift clears the threshold, and nobody else', () => {
    const matches = matchRule(rule('gift_at_or_above', { minAmount: 500 }), donors, ctx);
    expect(matches).toHaveLength(1);
    expect(matches[0].donor.key).toBe('big@org.test');
    expect(matches[0].reason).toContain('Gave $750');
  });

  it('keys the match to the specific gift, so a second large gift fires again', () => {
    const matches = matchRule(rule('gift_at_or_above', { minAmount: 500 }), donors, ctx);
    expect(matches[0].firedKey).toBe(`big@org.test::gift_at_or_above:${ago(30)}:750`);

    const later = aggregateAutomationDonors([
      { donor_email: 'big@org.test', amount: 750, received_date: ago(30) },
      { donor_email: 'big@org.test', amount: 900, received_date: ago(1) },
    ]);
    const second = matchRule(rule('gift_at_or_above', { minAmount: 500 }), later, ctx);
    expect(second[0].firedKey).not.toBe(matches[0].firedKey);
  });
});

describe('matchRule — gone_quiet', () => {
  it('uses the org cadence times the multiple as the threshold', () => {
    const donors = aggregateAutomationDonors([
      {
        donor_email: 'quiet@org.test',
        donor_name: 'Quiet One',
        amount: 100,
        received_date: ago(200),
      },
      { donor_email: 'current@org.test', amount: 100, received_date: ago(30) },
    ]);
    // Cadence 90 x multiple 2 = 180 days. Only the 200-day donor clears it.
    const matches = matchRule(rule('gone_quiet', { cadenceMultiple: 2 }), donors, ctx);
    expect(matches.map((m) => m.donor.key)).toEqual(['quiet@org.test']);
    expect(matches[0].reason).toContain('No gift for 200 days');
    expect(matches[0].reason).toContain('past 180');
  });

  it('keys on the last gift date, so silence after the same gift fires once', () => {
    const donors = aggregateAutomationDonors([
      { donor_email: 'quiet@org.test', amount: 100, received_date: ago(200) },
    ]);
    const first = matchRule(rule('gone_quiet', { cadenceMultiple: 2 }), donors, ctx);
    const seen = rule('gone_quiet', { cadenceMultiple: 2 }, [first[0].firedKey]);
    expect(newMatches(seen, donors, ctx)).toHaveLength(0);

    // A new gift moves the last-gift date, so a later silence is a new event.
    const afterNewGift = aggregateAutomationDonors([
      { donor_email: 'quiet@org.test', amount: 100, received_date: ago(200) },
      { donor_email: 'quiet@org.test', amount: 100, received_date: ago(190) },
    ]);
    expect(newMatches(seen, afterNewGift, ctx)).toHaveLength(1);
  });
});

describe('matchRule — gift_anniversary', () => {
  it('matches when the anniversary falls inside the window', () => {
    const donors = aggregateAutomationDonors([
      {
        donor_email: 'ann@org.test',
        donor_name: 'Ann',
        amount: 100,
        received_date: '2024-08-12T00:00:00.000Z',
      },
      { donor_email: 'ann@org.test', amount: 100, received_date: ago(30) },
    ]);
    const matches = matchRule(rule('gift_anniversary', { windowDays: 14 }), donors, ctx);
    expect(matches).toHaveLength(1);
    expect(matches[0].firedKey).toBe('ann@org.test::gift_anniversary:2026');
    expect(matches[0].reason).toContain('2 years since their first gift');
  });

  it('does not match an anniversary outside the window', () => {
    const donors = aggregateAutomationDonors([
      { donor_email: 'later@org.test', amount: 100, received_date: '2024-11-20T00:00:00.000Z' },
    ]);
    expect(matchRule(rule('gift_anniversary', { windowDays: 14 }), donors, ctx)).toHaveLength(0);
  });

  it('does not match a donor whose first gift is under a year old', () => {
    const donors = aggregateAutomationDonors([
      { donor_email: 'fresh@org.test', amount: 100, received_date: ago(20) },
    ]);
    expect(matchRule(rule('gift_anniversary', { windowDays: 90 }), donors, ctx)).toHaveLength(0);
  });
});

describe('newMatches — the idempotency contract', () => {
  const donors: AutomationDonor[] = aggregateAutomationDonors([
    { donor_email: 'a@org.test', amount: 600, received_date: ago(10) },
    { donor_email: 'b@org.test', amount: 700, received_date: ago(9) },
  ]);

  it('drops occurrences already recorded on the rule', () => {
    const all = matchRule(rule('gift_at_or_above', { minAmount: 500 }), donors, ctx);
    expect(all).toHaveLength(2);
    const seen = rule('gift_at_or_above', { minAmount: 500 }, [all[0].firedKey]);
    const remaining = newMatches(seen, donors, ctx);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].firedKey).toBe(all[1].firedKey);
  });

  it('re-running against the same data produces nothing new', () => {
    const keys = matchRule(rule('gift_at_or_above', { minAmount: 500 }), donors, ctx).map(
      (m) => m.firedKey,
    );
    expect(newMatches(rule('gift_at_or_above', { minAmount: 500 }, keys), donors, ctx)).toEqual([]);
  });
});

describe('describeRule', () => {
  it('composes the sentence the row and the builder both show', () => {
    expect(describeRule('gift_at_or_above', { minAmount: 500 }, 'draft_thank_you')).toBe(
      'When a donor gives $500 or more, draft a thank-you for approval.',
    );
    expect(describeRule('first_gift', { withinDays: 30 }, 'create_task')).toBe(
      "When a donor's first gift arrives and is less than 30 days old, create a follow-up task for you.",
    );
  });

  it('falls back to the catalog default when the config is empty', () => {
    expect(describeRule('gone_quiet', {}, 'create_task')).toContain('2 times your own usual gap');
  });
});

describe('readTriggerValue', () => {
  it('clamps to the catalog bounds and falls back on nonsense', () => {
    const param = TRIGGER_CATALOG.first_gift.param;
    expect(readTriggerValue({ withinDays: 45 }, param)).toBe(45);
    expect(readTriggerValue({ withinDays: 10000 }, param)).toBe(param.max);
    expect(readTriggerValue({ withinDays: 'abc' }, param)).toBe(param.fallback);
    expect(readTriggerValue(null, param)).toBe(param.fallback);
  });
});

describe('describeLastChecked', () => {
  it('says CHECKED, never ran, and says never when it never has been', () => {
    expect(describeLastChecked(null, NOW)).toBe('Never checked');
    expect(describeLastChecked('not a date', NOW)).toBe('Never checked');
    expect(describeLastChecked(new Date(NOW.getTime() - 30 * 1000).toISOString(), NOW)).toBe(
      'Checked just now',
    );
    expect(describeLastChecked(new Date(NOW.getTime() - 5 * 60000).toISOString(), NOW)).toBe(
      'Checked 5 minutes ago',
    );
    expect(describeLastChecked(new Date(NOW.getTime() - 3 * 3600000).toISOString(), NOW)).toBe(
      'Checked 3 hours ago',
    );
    expect(describeLastChecked(ago(4), NOW)).toBe('Checked 4 days ago');
  });
});
