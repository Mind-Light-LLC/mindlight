import { describe, expect, it } from 'vitest';
import {
  LETTER_FILL_INS,
  MAX_RECIPIENTS,
  buildLetterMessages,
  draftProblems,
  parseRecipients,
  renderFillIns,
  resolveRecipients,
  unknownTokens,
  type LetterRecipient,
} from './fillIns';

const person = (over: Partial<LetterRecipient> = {}): LetterRecipient => ({
  name: 'Ada Lovelace',
  email: 'ada@example.org',
  values: {},
  ...over,
});

describe('renderFillIns', () => {
  it('derives first and full name from the recipient', () => {
    expect(renderFillIns('Dear {{first_name}}, ({{name}})', person())).toBe(
      'Dear Ada, (Ada Lovelace)',
    );
  });

  it('prefers an explicit first_name value over the parsed one', () => {
    expect(renderFillIns('Dear {{first_name}}', person({ values: { first_name: 'Ada B' } }))).toBe(
      'Dear Ada B',
    );
  });

  it('resolves supplied values and falls back to neutral text, never a raw token', () => {
    expect(renderFillIns('for {{amount}}', person({ values: { amount: '$250' } }))).toBe(
      'for $250',
    );

    const withoutValue = renderFillIns('for {{amount}} to {{program}}', person());
    expect(withoutValue).toBe('for your gift to our work');
    expect(withoutValue).not.toContain('{{');
  });

  it('falls back to "friend" when there is no name at all', () => {
    expect(renderFillIns('Hi {{first_name}}', person({ name: '' }))).toBe('Hi friend');
  });

  it('replaces every occurrence, not just the first', () => {
    expect(renderFillIns('{{first_name}} {{first_name}}', person())).toBe('Ada Ada');
  });

  it('leaves an unknown token exactly as written so review can catch it', () => {
    expect(renderFillIns('Dear {{nickname}}', person())).toBe('Dear {{nickname}}');
  });
});

describe('unknownTokens', () => {
  it('names only the tokens no fill-in resolves', () => {
    expect(unknownTokens('{{first_name}} {{nickname}} {{amount}}')).toEqual(['{{nickname}}']);
  });

  it('dedupes, and returns nothing for a clean template', () => {
    expect(unknownTokens('{{oops}} and {{oops}}')).toEqual(['{{oops}}']);
    expect(unknownTokens('Dear {{name}},')).toEqual([]);
  });
});

describe('parseRecipients', () => {
  it('reads the three shapes people paste', () => {
    const { recipients, rejected } = parseRecipients(
      ['Ada Lovelace <ada@example.org>', 'Grace Hopper, grace@example.org', 'kay@example.org'].join(
        '\n',
      ),
    );
    expect(rejected).toEqual([]);
    expect(recipients).toEqual([
      { name: 'Ada Lovelace', email: 'ada@example.org', values: {} },
      { name: 'Grace Hopper', email: 'grace@example.org', values: {} },
      { name: '', email: 'kay@example.org', values: {} },
    ]);
  });

  it('accepts a tab-separated paste out of a spreadsheet', () => {
    const { recipients } = parseRecipients('Grace Hopper\tgrace@example.org');
    expect(recipients[0]).toEqual({ name: 'Grace Hopper', email: 'grace@example.org', values: {} });
  });

  it('reports lines it could not read instead of dropping them', () => {
    const { recipients, rejected } = parseRecipients(
      ['ada@example.org', 'not an address', 'Grace <nope>'].join('\n'),
    );
    expect(recipients).toHaveLength(1);
    expect(rejected).toEqual(['not an address', 'Grace <nope>']);
  });

  it('ignores blank lines', () => {
    const { recipients, rejected } = parseRecipients('\n\nada@example.org\n\n');
    expect(recipients).toHaveLength(1);
    expect(rejected).toEqual([]);
  });
});

describe('resolveRecipients', () => {
  it('dedupes by address case-insensitively, first occurrence wins', () => {
    const { eligible } = resolveRecipients([
      person({ name: 'First' }),
      person({ name: 'Second', email: 'ADA@example.org' }),
    ]);
    expect(eligible).toHaveLength(1);
    expect(eligible[0].name).toBe('First');
  });

  it('returns the unreachable rather than silently shrinking the list', () => {
    const { eligible, excluded } = resolveRecipients([
      person(),
      person({ name: 'No address', email: '' }),
    ]);
    expect(eligible).toHaveLength(1);
    expect(excluded).toHaveLength(1);
    expect(excluded[0].name).toBe('No address');
  });
});

describe('buildLetterMessages', () => {
  it('renders subject and body per recipient, so review sees exactly what sends', () => {
    const messages = buildLetterMessages(
      [person(), person({ name: 'Grace Hopper', email: 'grace@example.org' })],
      'Thank you, {{first_name}}',
      'Dear {{name}}, thank you.',
    );
    expect(messages).toEqual([
      {
        to: 'ada@example.org',
        name: 'Ada Lovelace',
        subject: 'Thank you, Ada',
        body: 'Dear Ada Lovelace, thank you.',
      },
      {
        to: 'grace@example.org',
        name: 'Grace Hopper',
        subject: 'Thank you, Grace',
        body: 'Dear Grace Hopper, thank you.',
      },
    ]);
  });
});

describe('draftProblems', () => {
  it('is empty when the draft is ready', () => {
    expect(draftProblems([person()], 'Thank you', 'Dear {{first_name}},')).toEqual([]);
  });

  it('names an empty list, subject and body', () => {
    const problems = draftProblems([], '  ', '');
    expect(problems).toContain('No one is on the list yet.');
    expect(problems).toContain('The subject line is empty.');
    expect(problems).toContain('The letter is empty.');
  });

  it('refuses a list over the cap and names the cap', () => {
    const many = Array.from({ length: MAX_RECIPIENTS + 1 }, (_, i) =>
      person({ email: `p${i}@example.org` }),
    );
    expect(
      draftProblems(many, 'Subject', 'Body').some((p) => p.includes(String(MAX_RECIPIENTS))),
    ).toBe(true);
  });

  it('flags a token that would go out unresolved', () => {
    expect(
      draftProblems([person()], 'Subject', 'Dear {{nickname}},').some((p) =>
        p.includes('{{nickname}}'),
      ),
    ).toBe(true);
  });
});

describe('LETTER_FILL_INS', () => {
  it('every offered token is resolvable, so the palette cannot offer a dead chip', () => {
    const template = LETTER_FILL_INS.map((f) => f.token).join(' ');
    expect(unknownTokens(template)).toEqual([]);
    expect(renderFillIns(template, person())).not.toContain('{{');
  });
});

describe('personalization input boundaries', () => {
  it('renders replacement values literally without a second template pass', () => {
    const recipient = person({ values: { first_name: '{{amount}}', amount: '$250' } });
    expect(renderFillIns('Dear {{first_name}}', recipient)).toBe('Dear {{amount}}');
  });

  it.each([
    ['{{first_name}}', person({ values: { first_name: '{{amount}}' } })],
    ['{{name}}', person({ name: '{{program}}' })],
    ['{{organization}}', person({ values: { organization: '{{nickname}}' } })],
    ['{{amount}}', person({ values: { amount: '{{first_name}}' } })],
    ['{{program}}', person({ values: { program: '{{}}' } })],
  ])('blocks tokens introduced through %s values', (template, recipient) => {
    expect(draftProblems([recipient], 'Subject', template).length).toBeGreaterThan(0);
  });

  it('blocks empty token syntax in a template', () => {
    expect(draftProblems([person()], 'Subject {{}}', 'Body').length).toBeGreaterThan(0);
  });
});

describe('recipient import boundaries', () => {
  it.each([
    ['"Lovelace, Ada",ada@example.org', 'Lovelace, Ada'],
    ['"Ada ""Countess"" Lovelace"\tada@example.org', 'Ada "Countess" Lovelace'],
    ['"Ada Lovelace" <ada@example.org>', 'Ada Lovelace'],
  ])('reads a quoted name from %s', (line, name) => {
    expect(parseRecipients(line)).toEqual({
      recipients: [person({ name })],
      rejected: [],
    });
  });

  it.each([
    'ada@example.org,grace@example.org',
    'Ada <ada@example.org>, Grace <grace@example.org>',
    'ada@example.org, Grace <grace@example.org>',
    'Ada <ada@example.org>, grace@example.org',
    '"Ada Lovelace,ada@example.org',
    'ada@example.org>',
    'Ada <ada@example.org> trailing',
  ])('reports an ambiguous or malformed row instead of guessing: %s', (line) => {
    expect(parseRecipients(line)).toEqual({ recipients: [], rejected: [line] });
  });

  it('normalizes the first deduped recipient without changing the original input', () => {
    const original = person({ email: ' ADA@Example.ORG ' });
    const { eligible } = resolveRecipients([original, person({ name: 'Duplicate' })]);
    expect(eligible).toEqual([person()]);
    expect(original.email).toBe(' ADA@Example.ORG ');
    expect(buildLetterMessages(eligible, 'Subject', 'Body')[0].to).toBe('ada@example.org');
  });

  it('uses the same normalized address when preparing messages directly', () => {
    const messages = buildLetterMessages([person({ email: ' ADA@Example.ORG ' })], 'S', 'B');
    expect(messages[0].to).toBe('ada@example.org');
  });
});
