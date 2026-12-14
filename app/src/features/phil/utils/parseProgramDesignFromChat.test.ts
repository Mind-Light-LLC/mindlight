import { describe, expect, it } from 'vitest';
import { parseProgramDesignFromChat } from './parseProgramDesignFromChat';
import { parseProgramSpecV1 } from '@lib/programSpecV1';

const DESIGN_MARKDOWN = [
  '## Proposed Program: Bright Futures Youth Mentoring',
  '',
  '**Category:** Youth Services',
  '**Location:** East Austin, TX',
  '**Frequency:** Weekly',
  '',
  '### What It Is',
  'Bright Futures pairs high-school students with trained adult mentors for',
  'weekly one-on-one sessions focused on academic support and life skills.',
  '',
  '### Who It Serves',
  'Students in grades 9-12 referred by school counselors.',
  '',
  '### Next Steps',
  '- Recruit 12 mentors',
  '- Confirm a host site',
].join('\n');

describe('parseProgramDesignFromChat', () => {
  it('extracts name and labeled fields from a realistic program-design markdown', () => {
    const draft = parseProgramDesignFromChat({
      messageText: DESIGN_MARKDOWN,
      messageId: 'msg-123',
    });
    expect(draft).not.toBeNull();
    expect(draft?.name).toBe('Bright Futures Youth Mentoring');
    expect(draft?.category).toBe('Youth Services');
    expect(draft?.location).toBe('East Austin, TX');
    expect(draft?.frequency).toBe('Weekly');
    expect(draft?.status).toBe('draft');
    expect(draft?.description).toContain('pairs high-school students');
    // The payload's programSpec must satisfy the same validator the handler re-runs.
    const checked = parseProgramSpecV1(draft?.payload.programSpec);
    expect(checked.ok).toBe(true);
    expect(checked.spec?.name).toBe('Bright Futures Youth Mentoring');
    expect(checked.spec?.status).toBe('draft');
    expect(draft?.payload.name).toBe('Bright Futures Youth Mentoring');
    expect(draft?.payload.status).toBe('draft');
    expect(draft?.payload.idempotencyKey).toBe(draft?.idempotencyKey);
  });

  it('returns null for a plain conversational answer', () => {
    const draft = parseProgramDesignFromChat({
      messageText:
        'Great question! Your donor retention improved 12% quarter over quarter. ' +
        'I would keep the monthly newsletter cadence and thank-you calls going.',
      userPromptText: 'How is our donor retention trending?',
      messageId: 'msg-456',
    });
    expect(draft).toBeNull();
  });

  it('returns null when labeled fields exist but no confident name is found', () => {
    const draft = parseProgramDesignFromChat({
      messageText: [
        'Here are some general logistics to think about:',
        '',
        'Category: Education',
        'Location: Anywhere you like',
      ].join('\n'),
      messageId: 'msg-789',
    });
    expect(draft).toBeNull();
  });

  it('detects a design via the /program_creation prompt token even with sparse labels', () => {
    const draft = parseProgramDesignFromChat({
      messageText: [
        '# Riverside Reading Circle',
        '',
        'A weekly reading circle for third graders at the Riverside branch library.',
      ].join('\n'),
      userPromptText: '/program_creation Design a program for early literacy',
      messageId: 'msg-abc',
    });
    expect(draft).not.toBeNull();
    expect(draft?.name).toBe('Riverside Reading Circle');
    expect(draft?.description).toContain('weekly reading circle');
  });

  it('does not treat generic headings as a program name', () => {
    const draft = parseProgramDesignFromChat({
      messageText: [
        '## Overview',
        '',
        'Category: Education',
        'Location: Dallas',
        'Frequency: Monthly',
      ].join('\n'),
      messageId: 'msg-def',
    });
    expect(draft).toBeNull();
  });

  it('produces the same idempotency key on double parse (message id seeded)', () => {
    const a = parseProgramDesignFromChat({ messageText: DESIGN_MARKDOWN, messageId: 'msg-123' });
    const b = parseProgramDesignFromChat({ messageText: DESIGN_MARKDOWN, messageId: 'msg-123' });
    expect(a?.idempotencyKey).toBeTruthy();
    expect(a?.idempotencyKey).toBe(b?.idempotencyKey);
    expect(a?.idempotencyKey.length).toBeGreaterThan(8);
  });

  it('falls back to a deterministic content hash when no message id exists', () => {
    const a = parseProgramDesignFromChat({ messageText: DESIGN_MARKDOWN });
    const b = parseProgramDesignFromChat({ messageText: DESIGN_MARKDOWN });
    expect(a?.idempotencyKey).toBeTruthy();
    expect(a?.idempotencyKey).toBe(b?.idempotencyKey);
    // A different message must not collide onto the same key.
    const c = parseProgramDesignFromChat({
      messageText: DESIGN_MARKDOWN.replace('Bright Futures', 'New Horizons'),
    });
    expect(c?.idempotencyKey).not.toBe(a?.idempotencyKey);
  });
});
