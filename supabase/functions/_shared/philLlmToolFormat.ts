/**
 * Cross-provider tool format translation for Phil v2.
 *
 * Phil's internal tool registry uses Gemini-shaped function declarations
 * (`{ name, description, parameters: { type: 'object', properties, required } }`).
 * Anthropic's tools API uses `input_schema` instead of `parameters` but is
 * otherwise compatible JSON Schema. This module converts between them and
 * normalizes Anthropic's `tool_use` content blocks into a provider-neutral
 * `{ name, args, id }` shape that `chatExecute.ts` consumes the same way it
 * already consumes Gemini `functionCall` blocks.
 *
 * No tool execution lives here. Only translation.
 */

import type { GeminiWorkflowContent } from './philLlmTypes.ts';

export type PhilToolDeclaration = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type AnthropicTool = {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
};

export type AnthropicTextBlock = { type: 'text'; text: string };
export type AnthropicToolUseBlock = {
  type: 'tool_use';
  id: string;
  name: string;
  input: Record<string, unknown>;
};
export type AnthropicToolResultBlock = {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
  is_error?: boolean;
};
/** A media payload Anthropic can read: inline base64, or a (signed) URL it fetches. */
export type AnthropicMediaSource =
  { type: 'base64'; media_type: string; data: string } | { type: 'url'; url: string };
export type AnthropicImageBlock = { type: 'image'; source: AnthropicMediaSource };
export type AnthropicDocumentBlock = { type: 'document'; source: AnthropicMediaSource };

export type AnthropicContentBlockOut =
  | AnthropicTextBlock
  | AnthropicToolUseBlock
  | AnthropicToolResultBlock
  | AnthropicImageBlock
  | AnthropicDocumentBlock;

export type AnthropicMessage = {
  role: 'user' | 'assistant';
  content: string | AnthropicContentBlockOut[];
};

/** Convert Phil's Gemini-shaped tool declarations into Anthropic tools. */
export const buildAnthropicTools = (declarations: PhilToolDeclaration[]): AnthropicTool[] =>
  declarations.map((decl) => ({
    name: decl.name,
    description: decl.description,
    input_schema: decl.parameters,
  }));

/**
 * Convert internal Gemini-shape contents into Anthropic messages.
 * Strips the leading system-prompt user-turn (caller passes `system` separately).
 *
 * Phil convention: the first content is `{ role: 'user', parts: [{ text: systemPrompt }] }`.
 * The caller supplies that prompt as `system` to this function so Anthropic
 * uses its top-level `system` field instead of embedding it as the first user
 * turn (which Anthropic accepts but treats less specially).
 */
export const geminiContentsToAnthropicMessages = (
  contents: GeminiWorkflowContent[],
  options: { dropFirstSystem?: boolean } = {},
): AnthropicMessage[] => {
  const slice = options.dropFirstSystem ? contents.slice(1) : contents;
  return slice
    .map((c): AnthropicMessage | null => {
      const role: 'user' | 'assistant' = c.role === 'model' ? 'assistant' : 'user';
      const text = (c.parts || []).map((p) => p.text || '').join('');
      if (!text) return null;
      return { role, content: text };
    })
    .filter((m): m is AnthropicMessage => m !== null);
};

/** Extract the first text block from an Anthropic response content array. */
export const extractAnthropicText = (blocks: AnthropicContentBlockOut[] | undefined): string => {
  if (!Array.isArray(blocks)) return '';
  const parts: string[] = [];
  for (const block of blocks) {
    if (block.type === 'text' && typeof block.text === 'string') {
      parts.push(block.text);
    }
  }
  return parts.join('\n').trim();
};

/** Extract tool_use blocks from an Anthropic response. */
export const extractAnthropicToolUses = (
  blocks: AnthropicContentBlockOut[] | undefined,
): AnthropicToolUseBlock[] => {
  if (!Array.isArray(blocks)) return [];
  const out: AnthropicToolUseBlock[] = [];
  for (const block of blocks) {
    if (
      block.type === 'tool_use' &&
      typeof block.id === 'string' &&
      typeof block.name === 'string'
    ) {
      out.push({
        type: 'tool_use',
        id: block.id,
        name: block.name,
        input: (block.input && typeof block.input === 'object' ? block.input : {}) as Record<
          string,
          unknown
        >,
      });
    }
  }
  return out;
};

/**
 * Append a tool result + the assistant turn that produced the tool_use call
 * to a running Anthropic conversation. Anthropic's protocol requires the
 * `tool_result` block to be in a user-role message immediately following the
 * assistant message that produced the `tool_use`.
 */
export const appendAnthropicToolTurn = (
  priorMessages: AnthropicMessage[],
  assistantBlocks: AnthropicContentBlockOut[],
  toolResults: AnthropicToolResultBlock[],
): AnthropicMessage[] => {
  const next = [...priorMessages];
  next.push({ role: 'assistant', content: assistantBlocks });
  if (toolResults.length > 0) {
    next.push({ role: 'user', content: toolResults });
  }
  return next;
};

/** Serialize an arbitrary tool result for the Anthropic `tool_result.content` string field. */
export const serializeToolResultForAnthropic = (
  result: Record<string, unknown> | { error: string },
): string => {
  try {
    return JSON.stringify(result);
  } catch {
    return JSON.stringify({ error: 'tool result was not serializable' });
  }
};
