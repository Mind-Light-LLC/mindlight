/**
 * send_to_user contract types (Edge / Deno, and any future worker). Phil v4
 * always-on program, Phases 3 and 6 (plan approved by Dishant 2026-10-13).
 *
 * `send_to_user` is the single tool by which Phil reaches a person. Every
 * message lands in the thread (the inbox) first; text and email are extra
 * doors the person opened themselves, never the record.
 *
 * Domain fact, not a model fact: who may be reached, on which channel, and
 * when, is a property of the person's own preferences and the org's record,
 * whatever model composed the words. Pure types, no I/O, no `any`.
 */

import type { PhilBlock } from '../blocks.io.ts';

/** What the message waits for, if anything. */
export type SendExpects = 'none' | 'choice' | 'approval' | 'secure_input';

export const SEND_EXPECTS: readonly SendExpects[] = ['none', 'choice', 'approval', 'secure_input'];

/** The doors Phil may use. The inbox is the thread itself. */
export type DeliveryChannel = 'inbox' | 'sms' | 'email';

export const DELIVERY_CHANNELS: readonly DeliveryChannel[] = ['inbox', 'sms', 'email'];

/**
 * A request for a secret the person types into a vault form. It carries the
 * vault request id ONLY: the value never passes through Phil, the thread, a
 * text, or an email, in either direction.
 */
export interface SecureInputRequest {
  vaultRequestId: string;
  /** What is being asked for, in words ("the QuickBooks admin password"). */
  label: string;
}

/** One validated `send_to_user` call. */
export interface SendToUserMessage {
  text: string;
  /** Optional ordered concise topic-scoped bubbles emitted in one tool call. */
  messages?: string[];
  blocks: PhilBlock[];
  /** Channels the model narrowed to. Null means "whatever the person allows". */
  channels: DeliveryChannel[] | null;
  expects: SendExpects;
  /** The reply options, present only when `expects` is `choice`. */
  choices: string[] | null;
  /** The staged work item being approved, present only when `expects` is `approval`. */
  workItemId: string | null;
  /** Present only when `expects` is `secure_input`. */
  secureInput: SecureInputRequest | null;
  /** True when the turn stops here to wait for the person. */
  endsTurn: boolean;
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** Why a channel was left out of a plan. */
export type SkipReason =
  'not_enabled' | 'not_requested' | 'daily_cap' | 'no_external_for_secure_input';

/** One delivery the caller should make. */
export interface DeliveryStep {
  channel: DeliveryChannel;
  /** ISO time before which this step must not go out. Null means now. */
  notBefore: string | null;
  /** True when quiet hours pushed this step later. */
  deferred: boolean;
}

/** An ordered plan: the inbox first, then any external doors. */
export interface DeliveryPlan {
  steps: DeliveryStep[];
  skipped: { channel: DeliveryChannel; reason: SkipReason }[];
}
