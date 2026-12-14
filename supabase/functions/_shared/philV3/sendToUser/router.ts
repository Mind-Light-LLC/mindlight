/**
 * The `send_to_user` channel router (pure). Given one validated message, the
 * person's notification preferences, now, and how many external sends they
 * already had today, it returns the ordered delivery plan.
 *
 * The rules, all of them domain facts about the person:
 *   - The inbox (the thread) is ALWAYS the first step and goes out now. It is
 *     the record; a person cannot be reached anywhere the thread does not hold.
 *   - Text, then email, only when the person turned that door on, and only when
 *     the message did not narrow it away.
 *   - Quiet hours in the person's own timezone DEFER an external step to the
 *     first minute after the window, they never drop it.
 *   - Each external step costs one unit of the daily cap. The cap is counted on
 *     the local day the step will go out, so a step deferred past midnight
 *     starts a fresh day.
 *   - A secure input request never leaves the thread. A text or email that
 *     asks for a password is the shape of a phishing message, and teaching
 *     people to answer one is the harm.
 *
 * Consent and suppression are checked at send time by the delivery job, as in
 * `philNotify`: a preference is a wish, consent is a record. Quiet hours and
 * the local day reuse `philNotify/notifyPolicy.ts` rather than a second copy.
 *
 * No I/O, no `any`, no em dashes.
 */

import { localDay, type NotifyPrefs, quietUntil } from '../../philNotify/notifyPolicy.ts';
import type {
  DeliveryChannel,
  DeliveryPlan,
  DeliveryStep,
  SendToUserMessage,
  SkipReason,
} from './types.ts';

export interface RouteInput {
  message: Pick<SendToUserMessage, 'channels' | 'expects'>;
  prefs: NotifyPrefs;
  /** The recipient's IANA timezone. Overrides `prefs.timezone` when valid. */
  timezone?: string;
  now: Date;
  /** External sends (text and email) already made to this person today. */
  sentToday: number;
}

const EXTERNAL: readonly Exclude<DeliveryChannel, 'inbox'>[] = ['sms', 'email'];

function enabled(channel: Exclude<DeliveryChannel, 'inbox'>, prefs: NotifyPrefs): boolean {
  return channel === 'sms' ? prefs.smsEnabled : prefs.emailEnabled;
}

function validZone(name: string | undefined): name is string {
  if (!name) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** Build the ordered delivery plan. Pure; never throws. */
export function planDelivery(input: RouteInput): DeliveryPlan {
  const prefs: NotifyPrefs = validZone(input.timezone)
    ? { ...input.prefs, timezone: input.timezone }
    : input.prefs;
  const steps: DeliveryStep[] = [{ channel: 'inbox', notBefore: null, deferred: false }];
  const skipped: { channel: DeliveryChannel; reason: SkipReason }[] = [];

  const openAt = quietUntil(input.now, prefs);
  const deferred = openAt.getTime() !== input.now.getTime();
  const today = localDay(input.now, prefs.timezone);
  const sendDay = localDay(openAt, prefs.timezone);
  let used = sendDay === today ? Math.max(0, Math.floor(input.sentToday)) : 0;

  for (const channel of EXTERNAL) {
    let reason: SkipReason | null = null;
    if (input.message.expects === 'secure_input') reason = 'no_external_for_secure_input';
    else if (!enabled(channel, prefs)) reason = 'not_enabled';
    else if (input.message.channels && !input.message.channels.includes(channel)) {
      reason = 'not_requested';
    } else if (used >= prefs.dailyCap) reason = 'daily_cap';

    if (reason) {
      skipped.push({ channel, reason });
      continue;
    }
    used += 1;
    steps.push({ channel, notBefore: deferred ? openAt.toISOString() : null, deferred });
  }
  return { steps, skipped };
}
