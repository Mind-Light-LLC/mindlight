import { describe, it, expect } from 'vitest';
import {
  renderMergeFields,
  resolveRecipients,
  buildMessages,
  draftProblems,
  MAILER_MAX_RECIPIENTS,
} from './mailerModel';

describe('renderMergeFields', () => {
  const donor = {
    name: 'Priya Bennett',
    firstName: 'Priya',
    email: 'priya@example.org',
    totalGiven: 1234.6,
    lastGift: '2026-07-30T12:00:00Z',
  };

  it('resolves every offered token', () => {
    const out = renderMergeFields(
      'Dear {{first_name}} ({{name}}), thank you for {{lifetime_total}} since {{last_gift_date}}.',
      donor,
    );
    expect(out).toContain('Priya');
    expect(out).toContain('Priya Bennett');
    expect(out).toContain('$1,235');
    expect(out).not.toContain('{{');
  });

  it('falls back neutrally so no raw token or blank ever renders', () => {
    const bare = renderMergeFields('Hi {{first_name}}, {{lifetime_total}}, {{last_gift_date}}', {});
    expect(bare).toBe('Hi friend, $0, your last gift');
  });

  it('derives a first name from the full name when none is stored', () => {
    expect(renderMergeFields('{{first_name}}', { name: 'Devon Diallo' })).toBe('Devon');
  });
});

describe('resolveRecipients', () => {
  it('splits reachable from unreachable and dedupes by normalized email', () => {
    const { eligible, excluded } = resolveRecipients([
      { name: 'A', email: 'a@x.org' },
      { name: 'A dupe', email: 'A@X.ORG' },
      { name: 'No email' },
      { name: 'Bad email', email: 'not-an-email' },
      { name: 'B', email: 'b@x.org' },
    ]);
    expect(eligible.map((d) => d.name)).toEqual(['A', 'B']);
    expect(excluded.map((d) => d.name)).toEqual(['No email', 'Bad email']);
  });
});

describe('buildMessages', () => {
  it('renders per-recipient subject and body, exactly what will send', () => {
    const messages = buildMessages(
      [
        { name: 'Ada One', firstName: 'Ada', email: 'ada@x.org', totalGiven: 100 },
        { name: 'Ben Two', firstName: 'Ben', email: 'ben@x.org', totalGiven: 250 },
      ],
      'Thank you, {{first_name}}',
      'Your {{lifetime_total}} means the world.',
    );
    expect(messages).toEqual([
      {
        to: 'ada@x.org',
        name: 'Ada One',
        subject: 'Thank you, Ada',
        body: 'Your $100 means the world.',
      },
      {
        to: 'ben@x.org',
        name: 'Ben Two',
        subject: 'Thank you, Ben',
        body: 'Your $250 means the world.',
      },
    ]);
  });
});

describe('draftProblems', () => {
  const someone = [{ name: 'A', email: 'a@x.org' }];

  it('passes a complete draft', () => {
    expect(draftProblems(someone, 'Subject', 'Body')).toEqual([]);
  });

  it('names each missing requirement', () => {
    const problems = draftProblems([], '', '');
    expect(problems).toHaveLength(3);
  });

  it('enforces the recipient cap', () => {
    const crowd = Array.from({ length: MAILER_MAX_RECIPIENTS + 1 }, (_, i) => ({
      email: `d${i}@x.org`,
    }));
    expect(draftProblems(crowd, 's', 'b').some((p) => p.includes('cap'))).toBe(true);
  });
});
