/**
 * Deterministic vLLM context-budget and max_completion_tokens safety clamp.
 *
 * Keeps `estimated_input_tokens + max_completion_tokens` strictly inside the
 * live vLLM `--max-model-len` window (`16_384` default, overridable via
 * `PHIL_VLLM_MAX_MODEL_LEN` when upgraded to 32k+) so Gemma 4 31B never
 * rejects a workspace turn with HTTP 400 context overflow.
 *
 * No `any`. No em dashes.
 */

export const DEFAULT_VLLM_MAX_MODEL_LEN = 16_384 as const;
export const MIN_CLAMPED_OUTPUT_TOKENS = 256 as const;
export const DEFAULT_TOOL_TURN_OUTPUT_RESERVE_TOKENS = 1_024 as const;
export const VLLM_SAFETY_HEADROOM_TOKENS = 384 as const;
/** Conservative chars-per-token ratio for JSON tool schemas + prose on Gemma. */
const CONSERVATIVE_CHARS_PER_TOKEN = 3.2;

export type BudgetEnvGetter = (key: string) => string | undefined;

export function resolveVllmMaxModelLen(env?: BudgetEnvGetter): number {
  const getter = env ?? ((k: string) => Deno.env.get(k));
  const raw = getter('PHIL_VLLM_MAX_MODEL_LEN') ?? getter('VLLM_MAX_MODEL_LEN');
  if (raw) {
    const parsed = Number.parseInt(raw.trim(), 10);
    if (Number.isFinite(parsed) && parsed >= 2_048 && parsed <= 262_144) {
      return parsed;
    }
  }
  return DEFAULT_VLLM_MAX_MODEL_LEN;
}

export function estimateWirePayloadTokens(messages: unknown, tools: unknown): number {
  let chars = 0;
  try {
    chars += JSON.stringify(messages ?? []).length;
  } catch {
    chars += 4_000;
  }
  try {
    chars += JSON.stringify(tools ?? []).length;
  } catch {
    chars += 2_000;
  }
  return Math.ceil(chars / CONSERVATIVE_CHARS_PER_TOKEN) + 128;
}

export interface ClampMaxTokensInput {
  readonly requestedMaxTokens: number;
  readonly estimatedInputTokens: number;
  readonly maxModelLen: number;
}

export function clampVllmMaxCompletionTokens(input: ClampMaxTokensInput): number {
  const requested = Math.max(MIN_CLAMPED_OUTPUT_TOKENS, Math.ceil(input.requestedMaxTokens));
  const available =
    input.maxModelLen - Math.ceil(input.estimatedInputTokens) - VLLM_SAFETY_HEADROOM_TOKENS;
  if (available <= MIN_CLAMPED_OUTPUT_TOKENS) return MIN_CLAMPED_OUTPUT_TOKENS;
  return Math.min(requested, available);
}

const PINNED_TOOL_NAMES = new Set<string>([
  'send_to_user',
  'load_tools',
  'request_tool_pack',
  'load_tool_pack',
  'ask_clarifying_questions',
  'connect_integration',
  'stage_connect_integration',
  'navigate_user',
  'open_record',
  'propose_action',
]);

function extractToolName(tool: unknown): string {
  if (!tool || typeof tool !== 'object') return '';
  const rec = tool as Record<string, unknown>;
  if (typeof rec.name === 'string') return rec.name;
  const fn = rec.function;
  if (fn && typeof fn === 'object' && typeof (fn as Record<string, unknown>).name === 'string') {
    return (fn as Record<string, unknown>).name as string;
  }
  return '';
}

function extractLatestUserText(messages: unknown): string {
  if (!Array.isArray(messages)) return '';
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (!msg || typeof msg !== 'object') continue;
    const rec = msg as Record<string, unknown>;
    if (rec.role !== 'user') continue;
    if (typeof rec.content === 'string') return rec.content.toLowerCase();
    if (Array.isArray(rec.content)) {
      const parts = rec.content
        .map((part) =>
          part &&
          typeof part === 'object' &&
          typeof (part as Record<string, unknown>).text === 'string'
            ? ((part as Record<string, unknown>).text as string)
            : '',
        )
        .filter((s) => s.length > 0);
      if (parts.length > 0) return parts.join(' ').toLowerCase();
    }
  }
  return '';
}

function toolMatchesLatestUserText(toolName: string, lowerUserText: string): boolean {
  if (!toolName || !lowerUserText) return false;
  const tokens = toolName
    .toLowerCase()
    .split(/[-_]+/)
    .filter((tok) => tok.length >= 4);
  for (const tok of tokens) {
    if (lowerUserText.includes(tok)) return true;
    if (tok.endsWith('ies') && tok.length >= 6 && lowerUserText.includes(`${tok.slice(0, -3)}y`)) {
      return true;
    }
    if (tok.endsWith('s') && tok.length >= 5 && lowerUserText.includes(tok.slice(0, -1))) {
      return true;
    }
  }
  return false;
}

export interface TrimToolsInput<T> {
  readonly messages: unknown;
  readonly tools: readonly T[];
  readonly maxModelLen: number;
  readonly minOutputTokens?: number;
}

export interface TrimToolsResult<T> {
  readonly tools: readonly T[];
  readonly droppedCount: number;
  readonly estimatedInputTokens: number;
}

export interface CompactMessagesInput {
  readonly messages: readonly Record<string, unknown>[];
  readonly tools: readonly unknown[];
  readonly maxModelLen: number;
  readonly minOutputTokens?: number;
}

export interface CompactMessagesResult {
  readonly messages: readonly Record<string, unknown>[];
  readonly compactedToolResults: number;
  readonly droppedHistoryMessages: number;
  readonly estimatedInputTokens: number;
}

const COMPACT_TOOL_RESULT_THRESHOLD_CHARS = 1_200;
const COMPACT_TOOL_RESULT_PREVIEW_CHARS = 500;
const COMPACT_TOOL_STUB_SUFFIX =
  '\n[earlier tool output compacted to preserve KV cache and context budget]';

/**
 * Tail-first context compaction: when `messages + tools` exceeds the vLLM
 * window, compact older `tool` outputs and drop oldest prior turns BEFORE
 * trimming tool schemas, so the `tools + messages[0]` KV-cache prefix stays intact.
 */
export function compactMessagesToFitBudget(input: CompactMessagesInput): CompactMessagesResult {
  const reserve =
    (input.minOutputTokens ?? MIN_CLAMPED_OUTPUT_TOKENS) + VLLM_SAFETY_HEADROOM_TOKENS;
  const ceiling = Math.max(2_048, input.maxModelLen - reserve);
  let tokens = estimateWirePayloadTokens(input.messages, input.tools);
  if (tokens <= ceiling || input.messages.length <= 2) {
    return {
      messages: input.messages,
      compactedToolResults: 0,
      droppedHistoryMessages: 0,
      estimatedInputTokens: tokens,
    };
  }

  const next = input.messages.map((m) => ({ ...m }));
  let compactedToolResults = 0;

  // Step 1: Compact older `role: 'tool'` payloads (keep the final trailing tool round intact).
  let lastNonToolIdx = next.length - 1;
  while (lastNonToolIdx > 0 && next[lastNonToolIdx].role === 'tool') lastNonToolIdx -= 1;
  for (let i = 1; i < lastNonToolIdx && tokens > ceiling; i += 1) {
    const msg = next[i];
    if (msg.role !== 'tool' || typeof msg.content !== 'string') continue;
    if (msg.content.length <= COMPACT_TOOL_RESULT_THRESHOLD_CHARS) continue;
    msg.content =
      msg.content.slice(0, COMPACT_TOOL_RESULT_PREVIEW_CHARS) + COMPACT_TOOL_STUB_SUFFIX;
    compactedToolResults += 1;
    tokens = estimateWirePayloadTokens(next, input.tools);
  }

  // Step 2: If still over ceiling, drop oldest prior turns (index 1..lastUser-1) without
  // ever touching messages[0] (system) or the final user turn and its trailing tool rounds.
  let droppedHistoryMessages = 0;
  let lastUserIdx = next.length - 1;
  while (lastUserIdx > 0 && next[lastUserIdx].role !== 'user') lastUserIdx -= 1;
  while (tokens > ceiling && lastUserIdx > 1) {
    next.splice(1, 1);
    lastUserIdx -= 1;
    droppedHistoryMessages += 1;
    // Never leave orphaned tool results at index 1 without their assistant tool_calls.
    while (lastUserIdx > 1 && next[1]?.role === 'tool') {
      next.splice(1, 1);
      lastUserIdx -= 1;
      droppedHistoryMessages += 1;
    }
    tokens = estimateWirePayloadTokens(next, input.tools);
  }

  return {
    messages: next,
    compactedToolResults,
    droppedHistoryMessages,
    estimatedInputTokens: tokens,
  };
}

/**
 * If `messages + tools` exceeds `maxModelLen - minOutputTokens - headroom`,
 * drop non-pinned tools from the tail until the wire payload fits safely,
 * keeping tools whose name tokens appear in the latest user message ahead of
 * unrelated droppable tools.
 */
export function trimToolsToFitBudget<T>(input: TrimToolsInput<T>): TrimToolsResult<T> {
  const reserve =
    (input.minOutputTokens ?? MIN_CLAMPED_OUTPUT_TOKENS) + VLLM_SAFETY_HEADROOM_TOKENS;
  const ceiling = Math.max(2_048, input.maxModelLen - reserve);
  const initialTokens = estimateWirePayloadTokens(input.messages, input.tools);
  if (initialTokens <= ceiling || input.tools.length === 0) {
    return { tools: input.tools, droppedCount: 0, estimatedInputTokens: initialTokens };
  }

  const latestUserText = extractLatestUserText(input.messages);
  const pinned: T[] = [];
  const matchedDroppable: T[] = [];
  const unmatchedDroppable: T[] = [];
  for (const t of input.tools) {
    const name = extractToolName(t);
    if (PINNED_TOOL_NAMES.has(name)) pinned.push(t);
    else if (toolMatchesLatestUserText(name, latestUserText)) matchedDroppable.push(t);
    else unmatchedDroppable.push(t);
  }

  let keptDroppable = [...matchedDroppable, ...unmatchedDroppable];
  let current = [...pinned, ...keptDroppable];
  let tokens = estimateWirePayloadTokens(input.messages, current);
  while (tokens > ceiling && keptDroppable.length > 0) {
    const step = keptDroppable.length > matchedDroppable.length + 1 ? 2 : 1;
    keptDroppable = keptDroppable.slice(0, Math.max(0, keptDroppable.length - step));
    current = [...pinned, ...keptDroppable];
    tokens = estimateWirePayloadTokens(input.messages, current);
  }

  return {
    tools: current,
    droppedCount: input.tools.length - current.length,
    estimatedInputTokens: tokens,
  };
}
