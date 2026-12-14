/**
 * OpenAI chat-completions WIRE translation (Edge / Deno runtime).
 *
 * Pure functions only: no fetch, no env, no clock, no `any`. Everything that knows
 * the shape of an OpenAI request or response body lives here, so the provider shell
 * in `openaiCompat.ts` stays transport + error handling and both files stay under
 * the modularity cap. Same split as `anthropic.ts` / `anthropic.tools.ts`.
 *
 * WHY "COMPAT" AND NOT "OPENAI". This format is spoken by OpenAI, OpenRouter, and
 * most gateways, so one adapter plus a configurable base URL covers the field. That
 * is the whole point of the seam: swapping the destination must not mean writing a
 * new adapter. See `PHIL_OPENAI_BASE_URL` in the shell.
 *
 * THE ONE SHAPE THAT IS NOT OURS TO CHOOSE. `assistantRaw` round-trips through the
 * aware loop: the loop appends whatever a provider returned and hands it straight
 * back on the next round. The loop ALSO synthesizes its own assistant turns for
 * prior conversation history (`toPriorProviderTurns`, loop.ts) as
 * `[{ type: 'text', text }]`. So that block array is the LOOP's internal turn shape,
 * not Anthropic's wire format, and this adapter both emits and reads it. Emitting
 * OpenAI's native `tool_calls` shape here would break the loop the first time it
 * replayed a prior turn.
 *
 * Cross-turn safety, which is what makes a provider swap sound: `AwareHistoryTurn`
 * is `{ role, text }`, plain text with no vendor blocks, so no provider-shaped state
 * survives a turn boundary. Flipping the provider between turns cannot desync a
 * conversation.
 */

import { fenceUntrusted } from '../provenance.ts';
import {
  ALLOWED_DOCUMENT_TYPES,
  ALLOWED_IMAGE_TYPES,
  ATTACHMENT_PROVENANCE_NOTICE,
  resolveAttachmentInlineText,
  type ProviderAttachment,
} from './attachmentBlocks.ts';
import type {
  GenerateUsage,
  ProviderMessage,
  ProviderTool,
  ProviderToolCall,
  ProviderToolTurn,
} from './types.ts';

/** A JSON object on the wire. Narrower than `unknown` and never `any`. */
export type WireObject = Record<string, unknown>;

/** Narrow an unknown to a plain object, rejecting arrays and null. */
export function asRecord(value: unknown): WireObject | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as WireObject)
    : null;
}

/** Read a nested numeric field, returning 0 when absent or not finite. */
function numberAt(source: WireObject | null, key: string): number {
  if (!source) return 0;
  const raw = Number(source[key]);
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

/**
 * A tool declaration, in the `{ type: 'function', function: {...} }` shape. Our
 * `inputSchema` is already JSON-Schema, which is exactly what `parameters` wants,
 * so no schema rewriting happens here.
 */
export function toOpenAiTool(tool: ProviderTool): WireObject {
  return {
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema,
    },
  };
}

function safeOpenAiAttachmentUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0 || /[\x00-\x1f\x7f]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol === 'https:') return parsed.toString();
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function toImageDataUrl(mediaType: string, rawBase64: string): string | null {
  const trimmed = rawBase64.trim();
  if (trimmed.length === 0) return null;
  const clean = trimmed.replace(/^data:[^;]+;base64,/i, '').trim();
  if (clean.length === 0 || /[\s\x00-\x1f\x7f]/.test(clean)) return null;
  return `data:${mediaType};base64,${clean}`;
}

function formatAttachmentLabel(attachment: ProviderAttachment): string {
  const name = typeof attachment.fileName === 'string' ? attachment.fileName.trim() : '';
  return name.length > 0 ? `${name} (${attachment.mediaType})` : attachment.mediaType;
}

/**
 * Convert validated attachments + user text into OpenAI-compatible `content`:
 * returns the plain string `text` whenever no valid attachment part survives
 * (preserving byte-identical wire payloads for text-only turns), or
 * `[notice, ...parts, { type: 'text', text }]` with `image_url` parts for images
 * and structured `UPLOADED FILE` fenced text blocks for documents.
 */
export function buildOpenAiUserContent(
  text: string,
  attachments: readonly ProviderAttachment[] | undefined,
): string | WireObject[] {
  if (!attachments || attachments.length === 0) return text;
  const parts: WireObject[] = [];
  for (const attachment of attachments) {
    if (attachment.kind === 'image') {
      if (!ALLOWED_IMAGE_TYPES.has(attachment.mediaType)) continue;
      const imageUrl =
        'base64' in attachment.source
          ? toImageDataUrl(attachment.mediaType, attachment.source.base64)
          : 'url' in attachment.source
            ? safeOpenAiAttachmentUrl(attachment.source.url)
            : null;
      if (imageUrl) {
        parts.push({ type: 'image_url', image_url: { url: imageUrl } });
      }
      const ocrText = resolveAttachmentInlineText(attachment);
      if (ocrText) {
        const fenced = fenceUntrusted(
          'UPLOADED FILE',
          `Attached image text [${formatAttachmentLabel(attachment)}]:\n${ocrText}`,
        );
        if (fenced) parts.push({ type: 'text', text: fenced });
      }
      continue;
    }
    if (attachment.kind === 'document') {
      if (!ALLOWED_DOCUMENT_TYPES.has(attachment.mediaType)) continue;
      const inlineText = resolveAttachmentInlineText(attachment);
      if (inlineText) {
        const fenced = fenceUntrusted(
          'UPLOADED FILE',
          `Attached document [${formatAttachmentLabel(attachment)}]:\n${inlineText}`,
        );
        if (fenced) parts.push({ type: 'text', text: fenced });
        continue;
      }
      const hasValidBinarySource =
        ('base64' in attachment.source && attachment.source.base64.trim().length > 0) ||
        ('url' in attachment.source && safeOpenAiAttachmentUrl(attachment.source.url) !== null);
      if (hasValidBinarySource) {
        const fenced = fenceUntrusted(
          'UPLOADED FILE',
          `Attached document [${formatAttachmentLabel(attachment)}]: no inline extracted text block is present on this wire; check workspace file search if indexed, or say plainly if this binary or scan had no readable content.`,
        );
        if (fenced) parts.push({ type: 'text', text: fenced });
      }
    }
  }
  if (parts.length === 0) return text;
  return [{ type: 'text', text: ATTACHMENT_PROVENANCE_NOTICE }, ...parts, { type: 'text', text }];
}

/**
 * Flatten ONE loop turn into chat messages.
 *
 * The three-way union maps onto three roles. A tool result becomes a `tool` message
 * carrying the serialized output and the id it answers, which is the pairing this
 * format requires; an `isError` result is still delivered as content, because the
 * model has to see the failure to recover from it, and there is no error flag on a
 * tool message to carry it in.
 */
export function toChatMessages(turn: ProviderToolTurn): WireObject[] {
  if (turn.kind === 'user') {
    return [{ role: 'user', content: buildOpenAiUserContent(turn.text, turn.attachments) }];
  }
  if (turn.kind === 'tool_result') {
    return [
      {
        role: 'tool',
        tool_call_id: turn.result.toolUseId,
        content: turn.result.content,
      },
    ];
  }

  const blocks = Array.isArray(turn.raw) ? turn.raw : [];
  const text: string[] = [];
  const toolCalls: WireObject[] = [];
  for (const entry of blocks) {
    const block = asRecord(entry);
    if (!block) continue;
    if (block.type === 'text' && typeof block.text === 'string') {
      text.push(block.text);
    } else if (block.type === 'tool_use') {
      toolCalls.push({
        id: String(block.id ?? ''),
        type: 'function',
        function: {
          name: String(block.name ?? ''),
          arguments: JSON.stringify(block.input ?? {}),
        },
      });
    }
  }

  const message: WireObject = { role: 'assistant', content: text.join('\n') };
  if (toolCalls.length > 0) message.tool_calls = toolCalls;
  return [message];
}

function attachVolatileToLastUserMessage(messages: WireObject[], volatileSystem?: string): void {
  const volatile = (volatileSystem ?? '').trim();
  if (volatile.length === 0) return;
  const block = `[Turn Context]\n${volatile}`;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg.role !== 'user') continue;
    if (typeof msg.content === 'string') {
      msg.content = msg.content.length > 0 ? `${block}\n\n${msg.content}` : block;
      return;
    }
    if (Array.isArray(msg.content)) {
      msg.content = [{ type: 'text', text: block }, ...msg.content];
      return;
    }
  }
  messages.push({ role: 'user', content: block });
}

/**
 * Build the full message array for a tool turn: stable system first, then history.
 * When `volatileSystem` is supplied, it attaches to the final user message so
 * `messages[0]` and prior history remain an immutable KV-cache prefix.
 */
export function buildToolMessages(
  system: string,
  history: readonly ProviderToolTurn[],
  volatileSystem?: string,
): WireObject[] {
  const messages: WireObject[] = [{ role: 'system', content: system }];
  for (const turn of history) messages.push(...toChatMessages(turn));
  attachVolatileToLastUserMessage(messages, volatileSystem);
  return messages;
}

/** Build the message array for a plain (non-tool) completion. */
export function buildTextMessages(
  system: string,
  messages: readonly ProviderMessage[],
): WireObject[] {
  const out: WireObject[] = [];
  if (system.trim().length > 0) out.push({ role: 'system', content: system });
  for (const message of messages) {
    const content =
      message.role === 'user'
        ? buildOpenAiUserContent(message.content, message.attachments)
        : message.content;
    out.push({ role: message.role, content });
  }
  return out;
}

/**
 * Read the tool calls off a response message, defensively.
 *
 * A call whose `arguments` will not parse is KEPT with empty args rather than
 * dropped. The model still made a decision, and dropping it would present the turn
 * as "answered directly", which is a different and wrong observation.
 */
export function readToolCalls(message: WireObject): ProviderToolCall[] {
  const raw = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  const out: ProviderToolCall[] = [];
  for (const entry of raw) {
    const call = asRecord(entry);
    const fn = call ? asRecord(call.function) : null;
    if (!call || !fn || typeof fn.name !== 'string') continue;
    let args: WireObject = {};
    try {
      const parsed = JSON.parse(typeof fn.arguments === 'string' ? fn.arguments : '{}');
      const record = asRecord(parsed);
      if (record) args = record;
    } catch {
      // Kept with empty args on purpose. See the doc comment above.
    }
    out.push({ id: String(call.id ?? `call_${out.length}`), name: fn.name, args });
  }
  return out;
}

const CLOSED_THOUGHT_CHANNEL_RE =
  /<\|channel>thought\s*([\s\S]*?)<channel\|>|<thought>\s*([\s\S]*?)<\/thought>/gi;
const CONTINUATION_THOUGHT_CHANNEL_RE = /^([\s\S]*?)<channel\|>/i;
const UNCLOSED_THOUGHT_CHANNEL_RE = /<\|channel>thought[\s\S]*$|<thought>[\s\S]*$/i;

export interface StrippedThoughtChannels {
  cleanedText: string;
  thoughts: string[];
  hadUnclosedThought: boolean;
}

/**
 * Strip closed `<|channel>thought...<channel|>` blocks and post-tool continuation
 * `...<channel|>` prefixes first (recording their text), then strip any trailing
 * unclosed `<|channel>thought...` span from truncated outputs so raw reasoning
 * tokens never leak into user-visible assistant content.
 */
export function stripThoughtChannels(text: string): StrippedThoughtChannels {
  const thoughts: string[] = [];
  let matchedClosed = false;
  let withoutClosed = text.replace(CLOSED_THOUGHT_CHANNEL_RE, (_m, g1, g2) => {
    matchedClosed = true;
    const note = String(g1 ?? g2 ?? '').trim();
    if (note.length > 0) thoughts.push(note);
    return '';
  });
  if (withoutClosed.includes('<channel|>')) {
    withoutClosed = withoutClosed.replace(CONTINUATION_THOUGHT_CHANNEL_RE, (_m, g1) => {
      matchedClosed = true;
      const note = String(g1 ?? '').trim();
      if (note.length > 0) thoughts.push(note);
      return '';
    });
  }
  const hadUnclosedThought = UNCLOSED_THOUGHT_CHANNEL_RE.test(withoutClosed);
  const withoutUnclosed = hadUnclosedThought
    ? withoutClosed.replace(UNCLOSED_THOUGHT_CHANNEL_RE, '')
    : withoutClosed;
  return {
    cleanedText: matchedClosed || hadUnclosedThought ? withoutUnclosed.trim() : text,
    thoughts,
    hadUnclosedThought,
  };
}

/** The loop's internal assistant-turn blocks. See the header note on `assistantRaw`. */
export function toAssistantRaw(text: string, toolCalls: readonly ProviderToolCall[]): unknown[] {
  const { cleanedText, thoughts, hadUnclosedThought } = stripThoughtChannels(text);
  const trimmedText = cleanedText.trim();
  const noteList = [...thoughts];
  if (
    noteList.length === 0 &&
    !hadUnclosedThought &&
    toolCalls.length > 0 &&
    trimmedText.length > 0
  ) {
    noteList.push(trimmedText);
  }
  return [
    ...noteList.map((thinking) => ({ type: 'thinking', thinking })),
    ...(trimmedText.length > 0 ? [{ type: 'text', text: trimmedText }] : []),
    ...toolCalls.map((call) => ({
      type: 'tool_use',
      id: call.id,
      name: call.name,
      input: call.args,
    })),
  ];
}

/**
 * Normalize usage onto `GenerateUsage`.
 *
 * Two mappings that are NOT symmetric with Anthropic and must not be assumed:
 *
 *   - `cacheReadTokens` comes from `prompt_tokens_details.cached_tokens`. There is no
 *     `cacheWriteTokens` analogue, because prefix caching here is automatic and has no
 *     billed write step. Leaving it undefined is the honest answer; defaulting it to 0
 *     would read as "we wrote nothing to cache" rather than "the concept does not apply".
 *   - `completion_tokens` ALREADY INCLUDES reasoning tokens, which are billed at the
 *     output rate. So a reasoning-heavy turn costs correctly through the existing cost
 *     model with no special case, and `completion_tokens_details.reasoning_tokens` is
 *     informational only. Do not add it on top; that double counts.
 */
export function readUsage(body: WireObject): GenerateUsage | undefined {
  const usage = asRecord(body.usage);
  if (!usage) return undefined;
  const promptTokens = numberAt(usage, 'prompt_tokens');
  const completionTokens = numberAt(usage, 'completion_tokens');
  if (promptTokens <= 0 && completionTokens <= 0) return undefined;
  const totalRaw = numberAt(usage, 'total_tokens');
  const cacheRead =
    numberAt(asRecord(usage.prompt_tokens_details), 'cached_tokens') ||
    numberAt(usage, 'cache_read_input_tokens');
  return {
    promptTokens,
    completionTokens,
    totalTokens: totalRaw > 0 ? totalRaw : promptTokens + completionTokens,
    ...(cacheRead > 0 ? { cacheReadTokens: cacheRead } : {}),
  };
}

/**
 * Map our tool-choice union onto the wire field. Returns undefined for the default
 * `auto` posture so the request stays minimal and the gateway's own default applies.
 */
export function toToolChoice(
  choice: 'auto' | 'none' | { type: 'tool'; name: string } | undefined,
): WireObject | string | undefined {
  if (choice === 'none') return 'none';
  if (choice && typeof choice === 'object') {
    return { type: 'function', function: { name: choice.name } };
  }
  return undefined;
}

/**
 * Translate a finish_reason into the loop's stop vocabulary.
 *
 * The loop reads `'tool_use'` to mean "execute and come back" and `'max_tokens'` to
 * mean "truncated". `length` is the same condition as Anthropic's `max_tokens` and
 * must map onto it, or a truncated turn silently reads as a completed one.
 */
export function toStopReason(finishReason: unknown, hasToolCalls: boolean): string {
  if (hasToolCalls) return 'tool_use';
  if (finishReason === 'length') return 'max_tokens';
  return 'end_turn';
}
