import { describe, expect, it } from 'vitest';
import { buildPhilGreeting, getLocalDayStamp, shouldUseDailyGreeting } from './personalization';

describe('personalization', () => {
  it('builds a direct daily greeting with no self-intro or small talk', () => {
    const greeting = buildPhilGreeting({
      user: {
        user_metadata: { full_name: 'Jordan Lee' },
      },
      now: new Date('2026-03-31T09:00:00'),
    });

    expect(greeting.content).toBe('Good morning, Jordan. What would you like to work on?');
    expect(greeting.content).not.toMatch(/here with|treated you|going so far/i);
  });

  it('uses the saved local day stamp to decide whether to show the full daily greeting', () => {
    const now = new Date('2026-03-31T15:30:00');

    expect(
      shouldUseDailyGreeting({
        memberContext: {
          last_daily_greeting_on: getLocalDayStamp(now),
        },
        now,
      }),
    ).toBe(false);

    expect(
      shouldUseDailyGreeting({
        memberContext: {
          last_daily_greeting_on: '2026-03-30',
        },
        now,
      }),
    ).toBe(true);
  });

  it('uses a neutral line for reentry instead of “here again / log off” copy', () => {
    const greeting = buildPhilGreeting({
      user: { user_metadata: { full_name: 'Test User' } },
      mode: 'reentry',
      now: new Date('2026-03-31T20:00:00'),
    });
    expect(greeting.content).toBe('What would you like to work on?');
    expect(greeting.content).not.toMatch(/here again|log off/i);
  });
});
