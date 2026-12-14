/**
 * The `send_to_user` tool definition and its argument parser (pure).
 *
 * The parser is the boundary: a model call either becomes a fully validated
 * `SendToUserMessage` or a refusal naming what was wrong. It fails closed on
 * every unknown key, so a field nobody reviewed (a `value` on a secure input,
 * say) is refused rather than carried. Blocks are bounded by the existing
 * `boundBlocks` pass in `blocks.io.ts`; nothing here re-implements a block rule.
 *
 * No I/O, no `any`, no em dashes.
 */

import { boundBlocks, type PhilBlock } from '../blocks.io.ts';
import type { ProviderTool } from '../providers/types.ts';
import {
  DELIVERY_CHANNELS,
  type DeliveryChannel,
  type ParseResult,
  SEND_EXPECTS,
  type SecureInputRequest,
  type SendExpects,
  type SendToUserMessage,
} from './types.ts';

export const SEND_TO_USER_TOOL_NAME = 'send_to_user' as const;

/** Bounds on the message itself. Blocks carry their own caps in BLOCK_CAPS. */
export const SEND_CAPS = {
  textMax: 4000,
  messagesMax: 10,
  choiceMin: 2,
  choiceMax: 4,
  choiceLabelMax: 80,
  idMax: 120,
  secureLabelMax: 120,
} as const;

const TOP_KEYS: ReadonlySet<string> = new Set([
  'text',
  'messages',
  'blocks',
  'channels',
  'expects',
  'choices',
  'work_item_id',
  'secure_input',
  'ends_turn',
]);

const SECURE_KEYS: ReadonlySet<string> = new Set(['vault_request_id', 'label']);

export const SEND_TO_USER_TOOL: ProviderTool = {
  name: SEND_TO_USER_TOOL_NAME,
  description:
    'Send a message to the person. This is the only way to reach them. It always lands in ' +
    'their Phil thread; a text or an email goes out only if they turned that on, outside ' +
    'their quiet hours and under their daily limit. Set `expects` when you need something ' +
    'back: `choice` with 2 to 4 `choices`, `approval` with the staged `work_item_id`, or ' +
    '`secure_input` with a `vault_request_id`. Never put a password, key or account number ' +
    'in any field: a secure input carries only the vault request id.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: [],
    properties: {
      text: { type: 'string', description: 'The message, in plain words.' },
      messages: {
        type: 'array',
        description:
          'Optional array of 1 to 10 concise, topic-scoped bubbles to send in one call instead of one wall of text.',
        items: { type: 'string' },
      },
      blocks: {
        type: 'array',
        description: 'Optional typed blocks (prose, metric, table, callout, card, document).',
        items: { type: 'object' },
      },
      channels: {
        type: 'array',
        description: 'Optional: narrow the doors used. The thread is always included.',
        items: { type: 'string', enum: [...DELIVERY_CHANNELS] },
      },
      expects: { type: 'string', enum: [...SEND_EXPECTS] },
      choices: { type: 'array', items: { type: 'string' } },
      work_item_id: { type: 'string' },
      secure_input: {
        type: 'object',
        additionalProperties: false,
        required: ['vault_request_id', 'label'],
        properties: {
          vault_request_id: { type: 'string' },
          label: { type: 'string' },
        },
      },
      ends_turn: {
        type: 'boolean',
        description: 'Stop the turn here. Forced true whenever `expects` is not `none`.',
      },
    },
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function bounded(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function readId(value: unknown, field: string): ParseResult<string> {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return { ok: false, error: `${field} must be a non-empty string` };
  }
  const id = value.trim();
  if (id.length > SEND_CAPS.idMax || !/^[A-Za-z0-9_.:-]+$/.test(id)) {
    return { ok: false, error: `${field} is not a valid id` };
  }
  return { ok: true, value: id };
}

function readChannels(value: unknown): ParseResult<DeliveryChannel[] | null> {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (!Array.isArray(value)) return { ok: false, error: 'channels must be an array' };
  const out: DeliveryChannel[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string' || !DELIVERY_CHANNELS.includes(raw as DeliveryChannel)) {
      return { ok: false, error: `unknown channel: ${String(raw).slice(0, 40)}` };
    }
    if (!out.includes(raw as DeliveryChannel)) out.push(raw as DeliveryChannel);
  }
  if (!out.includes('inbox')) out.unshift('inbox');
  return { ok: true, value: out };
}

function readChoices(value: unknown): ParseResult<string[]> {
  if (!Array.isArray(value)) return { ok: false, error: 'choice needs a choices array' };
  const out: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      return { ok: false, error: 'every choice must be a non-empty string' };
    }
    const label = bounded(raw, SEND_CAPS.choiceLabelMax);
    if (!out.includes(label)) out.push(label);
  }
  if (out.length < SEND_CAPS.choiceMin || out.length > SEND_CAPS.choiceMax) {
    return {
      ok: false,
      error: `choice needs ${SEND_CAPS.choiceMin} to ${SEND_CAPS.choiceMax} distinct choices`,
    };
  }
  return { ok: true, value: out };
}

function readSecureInput(value: unknown): ParseResult<SecureInputRequest> {
  if (!isRecord(value)) return { ok: false, error: 'secure_input needs an object' };
  for (const key of Object.keys(value)) {
    if (!SECURE_KEYS.has(key)) {
      return { ok: false, error: `secure_input may carry only a vault request id, not ${key}` };
    }
  }
  const id = readId(value.vault_request_id, 'secure_input.vault_request_id');
  if (!id.ok) return id;
  if (typeof value.label !== 'string' || value.label.trim().length === 0) {
    return { ok: false, error: 'secure_input.label must say what is being asked for' };
  }
  return {
    ok: true,
    value: { vaultRequestId: id.value, label: bounded(value.label, SEND_CAPS.secureLabelMax) },
  };
}

/** The fields each `expects` value requires, and refuses when absent. */
function readExpectation(
  args: Record<string, unknown>,
  expects: SendExpects,
): ParseResult<Pick<SendToUserMessage, 'choices' | 'workItemId' | 'secureInput'>> {
  const extras: [string, SendExpects][] = [
    ['choices', 'choice'],
    ['work_item_id', 'approval'],
    ['secure_input', 'secure_input'],
  ];
  for (const [key, owner] of extras) {
    if (args[key] !== undefined && args[key] !== null && expects !== owner) {
      return { ok: false, error: `${key} is only allowed when expects is ${owner}` };
    }
  }
  if (expects === 'choice') {
    const choices = readChoices(args.choices);
    if (!choices.ok) return choices;
    return { ok: true, value: { choices: choices.value, workItemId: null, secureInput: null } };
  }
  if (expects === 'approval') {
    const id = readId(args.work_item_id, 'work_item_id');
    if (!id.ok) return id;
    return { ok: true, value: { choices: null, workItemId: id.value, secureInput: null } };
  }
  if (expects === 'secure_input') {
    const secure = readSecureInput(args.secure_input);
    if (!secure.ok) return secure;
    return { ok: true, value: { choices: null, workItemId: null, secureInput: secure.value } };
  }
  return { ok: true, value: { choices: null, workItemId: null, secureInput: null } };
}

function readMessages(value: unknown): ParseResult<string[]> {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return { ok: false, error: 'messages must be an array of strings' };
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') {
      return { ok: false, error: 'every entry in messages must be a string' };
    }
    const clean = bounded(item, SEND_CAPS.textMax);
    if (clean.length > 0 && out.length < SEND_CAPS.messagesMax) out.push(clean);
  }
  return { ok: true, value: out };
}

/**
 * Validate one `send_to_user` call. Pure; never throws. An empty message (no
 * text and no surviving block) is refused: a send that says nothing is noise.
 */
export function parseSendToUserArgs(raw: unknown): ParseResult<SendToUserMessage> {
  if (!isRecord(raw)) return { ok: false, error: 'arguments must be an object' };
  for (const key of Object.keys(raw)) {
    if (!TOP_KEYS.has(key)) return { ok: false, error: `unknown field: ${key.slice(0, 40)}` };
  }
  const parsedMessages = readMessages(raw.messages);
  if (!parsedMessages.ok) return parsedMessages;
  const messages = parsedMessages.value;
  const rawText = typeof raw.text === 'string' ? bounded(raw.text, SEND_CAPS.textMax) : '';
  const text = rawText.length > 0 ? rawText : bounded(messages.join('\n\n'), SEND_CAPS.textMax);
  const blocks: PhilBlock[] = Array.isArray(raw.blocks)
    ? boundBlocks(raw.blocks as PhilBlock[])
    : [];
  if (text.length === 0 && blocks.length === 0) {
    return { ok: false, error: 'a message needs text or at least one valid block' };
  }

  const expectsRaw = raw.expects ?? 'none';
  if (typeof expectsRaw !== 'string' || !SEND_EXPECTS.includes(expectsRaw as SendExpects)) {
    return { ok: false, error: `unknown expects: ${String(expectsRaw).slice(0, 40)}` };
  }
  const expects = expectsRaw as SendExpects;
  const expectation = readExpectation(raw, expects);
  if (!expectation.ok) return expectation;

  const channels = readChannels(raw.channels);
  if (!channels.ok) return channels;

  if (raw.ends_turn !== undefined && typeof raw.ends_turn !== 'boolean') {
    return { ok: false, error: 'ends_turn must be a boolean' };
  }
  // Waiting for a reply and carrying on talking are not both possible.
  const endsTurn = expects !== 'none' ? true : raw.ends_turn === true;

  return {
    ok: true,
    value: {
      text,
      ...(messages.length > 0 ? { messages } : {}),
      blocks,
      channels: channels.value,
      expects,
      ...expectation.value,
      endsTurn,
    },
  };
}
