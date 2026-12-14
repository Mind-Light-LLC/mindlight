/**
 * The send_to_user channel router: inbox first, enabled doors only, quiet
 * hours in the person's own zone defer, the daily cap counts on the day the
 * step goes out. No `any`.
 */

import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { DEFAULT_PREFS, type NotifyPrefs } from '../../philNotify/notifyPolicy.ts';
import { planDelivery } from './router.ts';
import type { SendToUserMessage } from './types.ts';

const PT = 'America/Los_Angeles';
const both: NotifyPrefs = { ...DEFAULT_PREFS, smsEnabled: true, emailEnabled: true, timezone: PT };
const msg = (
  over: Partial<Pick<SendToUserMessage, 'channels' | 'expects'>> = {},
): Pick<SendToUserMessage, 'channels' | 'expects'> => ({
  channels: null,
  expects: 'none',
  ...over,
});
// 2026-10-13 14:00 PDT (UTC-7): daytime, outside the default 22:00 to 08:00 window.
const DAY = new Date('2026-10-13T21:00:00Z');
// 2026-10-13 23:30 PDT: inside the window; it opens at 08:00 PDT on the 14th.
const NIGHT = new Date('2026-10-14T06:30:00Z');

Deno.test('router | inbox only when no external door is on', () => {
  const plan = planDelivery({ message: msg(), prefs: DEFAULT_PREFS, now: DAY, sentToday: 0 });
  assertEquals(plan.steps, [{ channel: 'inbox', notBefore: null, deferred: false }]);
  assertEquals(plan.skipped, [
    { channel: 'sms', reason: 'not_enabled' },
    { channel: 'email', reason: 'not_enabled' },
  ]);
});

Deno.test('router | daytime: inbox, then sms, then email, all now', () => {
  const plan = planDelivery({ message: msg(), prefs: both, now: DAY, sentToday: 0 });
  assertEquals(
    plan.steps.map((s) => [s.channel, s.notBefore]),
    [
      ['inbox', null],
      ['sms', null],
      ['email', null],
    ],
  );
});

Deno.test('router | quiet hours defer external steps to the window end, inbox stays now', () => {
  const plan = planDelivery({ message: msg(), prefs: both, now: NIGHT, sentToday: 0 });
  assertEquals(plan.steps[0], { channel: 'inbox', notBefore: null, deferred: false });
  assertEquals(plan.steps[1], {
    channel: 'sms',
    notBefore: '2026-10-14T15:00:00.000Z',
    deferred: true,
  });
  assertEquals(plan.steps[2].notBefore, '2026-10-14T15:00:00.000Z');
});

Deno.test('router | quiet hours are read in the recipient timezone', () => {
  // 23:30 Pacific is 07:30 in London on the 14th: inside London's window too,
  // opening at 08:00 London (07:00Z).
  const plan = planDelivery({
    message: msg(),
    prefs: both,
    timezone: 'Europe/London',
    now: NIGHT,
    sentToday: 0,
  });
  assertEquals(plan.steps[1].notBefore, '2026-10-14T07:00:00.000Z');
  // 14:00 Pacific is 06:00 in Tokyo on the 14th: quiet there, open at 08:00 JST.
  const tokyo = planDelivery({
    message: msg(),
    prefs: both,
    timezone: 'Asia/Tokyo',
    now: DAY,
    sentToday: 0,
  });
  assertEquals(tokyo.steps[1].notBefore, '2026-10-13T23:00:00.000Z');
});

Deno.test('router | an invalid recipient timezone falls back to the prefs zone', () => {
  const plan = planDelivery({
    message: msg(),
    prefs: both,
    timezone: 'Mars/Olympus',
    now: DAY,
    sentToday: 0,
  });
  assertEquals(plan.steps[1].deferred, false);
});

Deno.test('router | the daily cap counts each external step', () => {
  const plan = planDelivery({ message: msg(), prefs: both, now: DAY, sentToday: 2 });
  assertEquals(
    plan.steps.map((s) => s.channel),
    ['inbox', 'sms'],
  );
  assertEquals(plan.skipped, [{ channel: 'email', reason: 'daily_cap' }]);
  const full = planDelivery({ message: msg(), prefs: both, now: DAY, sentToday: 3 });
  assertEquals(
    full.steps.map((s) => s.channel),
    ['inbox'],
  );
});

Deno.test('router | a step deferred into a new local day starts a fresh cap', () => {
  const plan = planDelivery({ message: msg(), prefs: both, now: NIGHT, sentToday: 3 });
  assertEquals(
    plan.steps.map((s) => s.channel),
    ['inbox', 'sms', 'email'],
  );
});

Deno.test('router | the message may narrow doors but never widen past prefs', () => {
  const narrowed = planDelivery({
    message: msg({ channels: ['inbox', 'email'] }),
    prefs: both,
    now: DAY,
    sentToday: 0,
  });
  assertEquals(
    narrowed.steps.map((s) => s.channel),
    ['inbox', 'email'],
  );
  assertEquals(narrowed.skipped, [{ channel: 'sms', reason: 'not_requested' }]);
  const widened = planDelivery({
    message: msg({ channels: ['inbox', 'sms'] }),
    prefs: DEFAULT_PREFS,
    now: DAY,
    sentToday: 0,
  });
  assertEquals(
    widened.steps.map((s) => s.channel),
    ['inbox'],
  );
});

Deno.test('router | a secure input request never leaves the thread', () => {
  const plan = planDelivery({
    message: msg({ expects: 'secure_input' }),
    prefs: both,
    now: DAY,
    sentToday: 0,
  });
  assertEquals(
    plan.steps.map((s) => s.channel),
    ['inbox'],
  );
  assertEquals(plan.skipped, [
    { channel: 'sms', reason: 'no_external_for_secure_input' },
    { channel: 'email', reason: 'no_external_for_secure_input' },
  ]);
});
