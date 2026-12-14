/**
 * Server-side conversation title generation.
 *
 * Generates a short, scannable thread title from the first Phil turn (user ask +
 * assistant reply) using the Gemma 4 31B Multi-LoRA economy router (`phil-31b-router`)
 * over the shared vLLM OpenAI-compatible inference bundle. Prompts and outputs stay
 * inside Mind Light's self-hosted inference boundary.
 *
 * Output is passed through `sanitizeGeneratedConversationTitle` (the shared
 * leak-guard) before returning. Any failure (halted provider, transport, junk,
 * empty) returns null so the caller can fall back to a deterministic title.
 *
 * Kept tiny on purpose: maxOutputTokens is small, the prompt is fixed, and the
 * model is `phil-31b-router` for low latency and cost. Pure relative to its
 * injected client, so it unit-tests with a fake client.
 */

import type { PhilLlmClient } from './philLlmTypes.ts';
import { sanitizeGeneratedConversationTitle } from './sanitizeConversationTitle.ts';

/** Default title model: Gemma 4 31B Multi-LoRA router adapter (small, fast, cheap). */
export const CONVERSATION_TITLE_MODEL = 'phil-31b-router';

/** Hard cap on the user text we send (titles need only the opening intent). */
const MAX_USER_CHARS = 2000;

/** Assistant excerpt cap: enough context without bloating the call. */
const MAX_ASSISTANT_CHARS = 800;

/** Output ceiling: a 3-6 word title is well under this; keeps cost trivial. */
const MAX_OUTPUT_TOKENS = 32;

const TITLE_SYSTEM_PROMPT = [
  'You write a short sidebar title for a nonprofit AI assistant chat thread.',
  'Summarize what the user wanted and what Phil is helping with; never copy their words verbatim.',
  'Use 3 to 6 words in title case. Focus on the task or topic (e.g. "NOFO Eligibility Review", "Clean Water Funder Brief").',
  'Ignore slash commands like \\analyze_grant_eligibility; describe the underlying work.',
  'No quotes, no trailing punctuation, no emoji, no preamble.',
  'Return only the title on a single line.',
].join(' ');

export interface ConversationTitleTurnContext {
  userMessage: string;
  assistantMessage?: string | null;
}

export interface GenerateConversationTitleDeps {
  /** Provider-neutral client from `createPhilEconomyInferenceBundle`. */
  llm: PhilLlmClient;
  /** Override the model id (defaults to `phil-31b-router`). */
  model?: string;
}

function buildTitleUserPrompt(context: ConversationTitleTurnContext): string {
  const user = String(context.userMessage ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  const userBlock = user.length > MAX_USER_CHARS ? user.slice(0, MAX_USER_CHARS) : user;

  const assistantRaw = String(context.assistantMessage ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  const assistantBlock =
    assistantRaw.length > MAX_ASSISTANT_CHARS
      ? `${assistantRaw.slice(0, MAX_ASSISTANT_CHARS).trim()}...`
      : assistantRaw;

  if (assistantBlock) {
    return [
      'Write a thread title from this first exchange.',
      '',
      'User asked:',
      userBlock,
      '',
      'Assistant replied (excerpt):',
      assistantBlock,
    ].join('\n');
  }

  return `Write the thread title for this user message:\n\n${userBlock}`;
}

/**
 * Produce a sanitized title for the first turn, or null on any failure.
 * Never throws: callers fall back to a deterministic client-side title.
 */
export async function generateConversationTitle(
  context: ConversationTitleTurnContext,
  deps: GenerateConversationTitleDeps,
): Promise<string | null> {
  const trimmed = String(context.userMessage ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!trimmed) return null;

  let text: string;
  try {
    const result = await deps.llm.completeChat({
      modelId: deps.model ?? CONVERSATION_TITLE_MODEL,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      temperature: 0.2,
      messages: [
        { role: 'system', content: TITLE_SYSTEM_PROMPT },
        {
          role: 'user',
          content: buildTitleUserPrompt(context),
        },
      ],
    });
    if (result.rawErrorCode) return null;
    text = result.text ?? '';
  } catch {
    return null;
  }

  return sanitizeGeneratedConversationTitle(text);
}
