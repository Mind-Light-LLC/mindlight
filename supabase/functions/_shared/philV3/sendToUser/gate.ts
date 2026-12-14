/**
 * Feature gate, system guidance, and safe inbox-only fallback synthesis for
 * wiring `send_to_user` into the live ReAct loop.
 *
 * Default OFF (`PHIL_SEND_TO_USER_GATE` unset and `enableSendToUserGate` omitted)
 * so existing callers remain byte-identical until explicitly enabled.
 * No `any`, no em dashes.
 */

import { DEFAULT_PREFS } from '../../philNotify/notifyPolicy.ts';
import { planDelivery, type RouteInput } from './router.ts';
import { parseSendToUserArgs, SEND_CAPS, SEND_TO_USER_TOOL_NAME } from './schema.ts';
import type { DeliveryPlan, SendToUserMessage } from './types.ts';
import {
  isExternalChannel,
  type PhilSendChannel,
  type PhilSendDoor,
  type SendDecision,
} from './outbox.ts';

export const PHIL_SEND_TO_USER_GATE_ENV = 'PHIL_SEND_TO_USER_GATE' as const;

export const FALLBACK_UNVERIFIED_USER_TEXT =
  'I could not verify that against your workspace records yet.' as const;

export const SEND_TO_USER_GUIDANCE =
  `USER DELIVERY GATE (${SEND_TO_USER_TOOL_NAME}): Your plain assistant text during tool ` +
  'rounds stays internal to the harness and is never shown to the person. Whenever you are ' +
  `ready to communicate with the person, call ${SEND_TO_USER_TOOL_NAME} with the verified ` +
  'message in `text` or `messages` (including inline `[kind:ref]` and `[action:target]` markers ' +
  'for every workspace record or staged action you state). When an answer covers multiple ' +
  'distinct topics (such as approvals + updates + next step), pass `messages: ["bubble 1...", ' +
  '"bubble 2...", ...]` with 1 short focused topic per bubble in a single call instead of ' +
  'cramming everything into one wall of text, and never repeat yourself across bubbles. Use ' +
  '1 bubble in `text` for a simple lookup or single draft. Set `ends_turn: true` only on your ' +
  'final message when your turn is complete. Set `expects` only when waiting on a `choice`, ' +
  '`approval`, or `secure_input`.';

function defaultReadEnv(key: string): string | undefined {
  try {
    return Deno.env.get(key);
  } catch {
    return undefined;
  }
}

/**
 * Resolves whether the `send_to_user` live loop gate is active. An explicit
 * boolean per-turn override wins over `PHIL_SEND_TO_USER_GATE`; defaults to `false`.
 */
export function isSendToUserGateEnabled(
  explicit?: boolean,
  readEnv: (key: string) => string | undefined = defaultReadEnv,
): boolean {
  if (typeof explicit === 'boolean') return explicit;
  const raw = readEnv(PHIL_SEND_TO_USER_GATE_ENV)?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'on';
}

/**
 * Synthesizes an `inbox`-only `SendToUserMessage` from cite-or-strip-verified
 * final text when the model finishes without calling `send_to_user`. Always
 * validates through `parseSendToUserArgs` and never enables external channels.
 */
export function synthesizeFallbackSendToUser(
  verifiedText: string,
  options: { fallbackText?: string } = {},
): SendToUserMessage {
  const candidate =
    verifiedText.trim() || options.fallbackText?.trim() || FALLBACK_UNVERIFIED_USER_TEXT;
  const boundedText = candidate.slice(0, SEND_CAPS.textMax);
  const parsed = parseSendToUserArgs({
    text: boundedText,
    channels: ['inbox'],
    expects: 'none',
    ends_turn: true,
  });
  if (parsed.ok) return parsed.value;
  return {
    text: FALLBACK_UNVERIFIED_USER_TEXT,
    blocks: [],
    channels: ['inbox'],
    expects: 'none',
    choices: null,
    workItemId: null,
    secureInput: null,
    endsTurn: true,
  };
}

/** What the one send check needs to know about one send on one channel. */
export interface SendCheckInput {
  door: PhilSendDoor;
  channel: PhilSendChannel;
  expects?: SendToUserMessage['expects'];
  now: Date;
  /**
   * The consent read for a text or email door: null when the person may be
   * reached there, else why not (`stopped`, `no_opt_in`, `no_verified_phone`,
   * `consent_unreadable`, `not_enabled`). Ignored for the inbox and web chat.
   */
  consentRefusal?: string | null;
  /** False when a proactive external send would pass the person's daily cap. */
  underDailyCap?: boolean;
  /** The end of the person's quiet hours, when they are in them now. */
  quietUntil?: Date | null;
}

/**
 * The one send check every door runs, so a message on any door gets the same
 * verdict. The rules are `planDelivery`'s, per step:
 *   - A secure input request never leaves the thread.
 *   - A text or email door needs the person's consent, on every door.
 *   - A proactive text or email (a notice) counts against the daily cap and
 *     waits out quiet hours. A reply to a message the person just sent does
 *     neither: they are waiting on it.
 *   - The inbox and the live web chat always go: the thread is the record.
 * Pure; never throws.
 */
export function decideSend(input: SendCheckInput): SendDecision {
  if (!isExternalChannel(input.channel)) return { verdict: 'send' };
  if (input.expects === 'secure_input') {
    return { verdict: 'refuse', reason: 'no_external_for_secure_input' };
  }
  if (input.consentRefusal) return { verdict: 'refuse', reason: input.consentRefusal };
  if (input.door === 'channel_reply') return { verdict: 'send' };
  if (input.underDailyCap === false) return { verdict: 'refuse', reason: 'daily_cap' };
  if (input.quietUntil && input.quietUntil.getTime() > input.now.getTime()) {
    return { verdict: 'defer', notBefore: input.quietUntil.toISOString(), reason: 'quiet_hours' };
  }
  return { verdict: 'send' };
}

/**
 * Plans delivery for a synthesized `inbox`-only fallback message through the
 * canonical `planDelivery` router so every user delivery has a `DeliveryPlan`.
 * Returns `null` when `verifiedText` is blank so empty stripped text or
 * prose-free structured turns are never clobbered with
 * `FALLBACK_UNVERIFIED_USER_TEXT` under a completed status.
 */
export function planFallbackSendToUser(
  verifiedText: string,
  route: Partial<Omit<RouteInput, 'message'>> = {},
): { message: SendToUserMessage; plan: DeliveryPlan } | null {
  if (verifiedText.trim().length === 0) return null;
  const message = synthesizeFallbackSendToUser(verifiedText);
  const plan = planDelivery({
    message,
    prefs: route.prefs ?? DEFAULT_PREFS,
    ...(route.timezone ? { timezone: route.timezone } : {}),
    now: route.now ?? new Date(),
    sentToday: route.sentToday ?? 0,
  });
  return { message, plan };
}
