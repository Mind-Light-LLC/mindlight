/**
 * Model-keyed request compat for every Anthropic Messages body Phil sends.
 *
 * Applied ONCE, at the single POST (bedrock/anthropicTransport.ts), against the
 * model the request will actually reach. Request builders never call it, so a
 * Bedrock fallback that swaps the model re-shapes the body for the model that
 * runs instead of the one that was asked for.
 *
 * Two shims live here, registered in scripts/audit/shim_registry.json:
 *
 *   `anthropic-thinking-and-tool-choice-allowlist` (compat). The 5.5 generation
 *   changed the request surface: Claude Opus 5.5 cannot disable thinking (it is
 *   always adaptive, `{type: "disabled"}` is a 400), Claude Sonnet 5.5 rejects
 *   `{type: "disabled"}` and turns thinking off with `{type: "between_tools"}`,
 *   and both reject a forced `tool_choice` (`any` / `tool`) with a 400. Every
 *   decision below is an ALLOWLIST lookup on an exact family, so a model released
 *   after this file was written gets NOTHING added: no thinking field, no effort,
 *   and a forced tool_choice downgraded to `auto`, which is valid on every model.
 *   Same fail-safe shape as anthropicSamplingSupport.ts.
 *
 *   `strong-tier-thinking-ration` (ration). Where thinking is on, the effort it
 *   runs at and the output headroom added for it are frozen numbers, not facts.
 *
 * WHY THINKING IS ON ONLY FOR THE STRONG TIER. The strong tier is Claude Opus 5.5,
 * which always thinks, and tierPolicy.ts routes a turn to strong only when
 * isComplexTurn scores it hard. So "thinking on complex turns only" is the tier
 * routing, and this file sets the effort and the headroom for it. The balanced
 * tier (Claude Sonnet 5.5) keeps the thinking-off posture production ran before
 * the bump, via `between_tools`.
 *
 * Thinking output is never answer text: extractAnthropicText reads `text` blocks
 * only, the stream reader fires onTextDelta for `text_delta` only, and the default
 * `display: "omitted"` returns thinking blocks with an empty `thinking` string.
 * Thinking blocks are carried back verbatim inside assistantBlocks, as the API
 * requires in a tool loop, and nowhere else.
 */

export type AnthropicRequestBody = Record<string, unknown>;

/**
 * Effort a strong-tier turn thinks at. RATION: the model's default is `medium`;
 * `high` is the documented floor for intelligence-sensitive work, and a strong
 * turn is by construction the hard one.
 */
export const STRONG_TIER_THINKING_EFFORT = 'high' as const;

/**
 * Output tokens added to `max_tokens` when the model thinks. RATION: thinking
 * counts toward `max_tokens`, and every builder sized its limit for a no-thinking
 * reply (2048 default, 512 for the plan phase). Billed only when used.
 */
export const THINKING_OUTPUT_HEADROOM_TOKENS = 8192 as const;

/** Families that always think and reject `thinking: {type: "disabled"}`. */
const ALWAYS_THINKING: readonly string[] = [
  'claude-opus-5-5',
  'claude-fable-5',
  'claude-fable-5-1',
];

/** Families that reject `disabled` and turn thinking off with `between_tools`. */
const BETWEEN_TOOLS_OFF: readonly string[] = ['claude-sonnet-5-5'];

/** Families that think when `thinking` is omitted but accept `disabled`. */
const DISABLE_ACCEPTED_DEFAULT_ON: readonly string[] = ['claude-opus-5', 'claude-sonnet-5'];

/** Families known to accept a forced `tool_choice` (`any` / `tool`). */
const FORCED_TOOL_CHOICE: readonly string[] = [
  'claude-3-haiku',
  'claude-3-opus',
  'claude-3-sonnet',
  'claude-3-5-sonnet',
  'claude-3-5-haiku',
  'claude-3-7-sonnet',
  'claude-opus-4',
  'claude-opus-4-0',
  'claude-opus-4-1',
  'claude-sonnet-4',
  'claude-sonnet-4-0',
  'claude-opus-4-5',
  'claude-sonnet-4-5',
  'claude-haiku-4-5',
  'claude-opus-4-6',
  'claude-sonnet-4-6',
  'claude-opus-4-7',
  'claude-opus-4-8',
];

const PROFILE_PREFIX = /^(?:(?:us|eu|apac|jp|au|global)\.)?anthropic\./;
const BEDROCK_VERSION = /-v\d+(?::\d+)?$/;
const DATE_SUFFIX = /(?:-|@)\d{8}$/;

/**
 * The bare family id: lower-cased, Bedrock profile prefix and version suffix
 * removed, dated snapshot suffix removed. `us.anthropic.claude-haiku-4-5-20251001-v1:0`
 * and `claude-haiku-4-5` both normalize to `claude-haiku-4-5`. Exact-family match
 * on purpose: a prefix match would read `claude-opus-5-5` as `claude-opus-5`.
 */
export function modelFamily(modelId: string | undefined | null): string {
  return (modelId ?? '')
    .trim()
    .toLowerCase()
    .replace(PROFILE_PREFIX, '')
    .replace(BEDROCK_VERSION, '')
    .replace(DATE_SUFFIX, '');
}

const inFamily = (modelId: string | undefined | null, families: readonly string[]): boolean => {
  const family = modelFamily(modelId);
  return family.length > 0 && families.includes(family);
};

/** True when the model cannot run with thinking off. Unknown ids return false. */
export function alwaysThinks(modelId: string | undefined | null): boolean {
  return inFamily(modelId, ALWAYS_THINKING);
}

/** True when the model accepts a forced tool_choice. Unknown ids return false. */
export function supportsForcedToolChoice(modelId: string | undefined | null): boolean {
  return inFamily(modelId, FORCED_TOOL_CHOICE);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Downgrade a forced tool_choice to `auto` (keeping disable_parallel_tool_use). */
function compatToolChoice(model: string, toolChoice: unknown): unknown {
  if (!isRecord(toolChoice)) return toolChoice;
  if (toolChoice.type !== 'tool' && toolChoice.type !== 'any') {
    return toolChoice;
  }
  if (supportsForcedToolChoice(model)) return toolChoice;
  const auto: Record<string, unknown> = { type: 'auto' };
  if (typeof toolChoice.disable_parallel_tool_use === 'boolean') {
    auto.disable_parallel_tool_use = toolChoice.disable_parallel_tool_use;
  }
  return auto;
}

/**
 * Return a copy of `body` shaped for `body.model`. Pure; the input is not mutated.
 * Only fields this file owns are touched: `thinking`, `output_config.effort`,
 * `max_tokens` (headroom when the model thinks), and a forced `tool_choice`.
 */
export function applyModelCompat(
  body: AnthropicRequestBody,
  opts: { progressNotes?: boolean } = {},
): AnthropicRequestBody {
  const model = typeof body.model === 'string' ? body.model : '';
  const out: AnthropicRequestBody = { ...body };
  if ('tool_choice' in out) {
    out.tool_choice = compatToolChoice(model, out.tool_choice);
  }

  if (alwaysThinks(model)) {
    // Omitting `thinking` is adaptive on these models, and any other value but
    // `adaptive` is a 400, so a stray one is removed rather than forwarded.
    if (!(isRecord(out.thinking) && out.thinking.type === 'adaptive')) {
      delete out.thinking;
    }
    // Progress notes (philV3/progressNotes.ts): these models return their
    // between-tool notes EMPTY unless asked for `display: "updates"`, which shows
    // the notes and keeps reasoning hidden. Visibility only; the model thinks the
    // same. The transport adds the beta this value needs.
    if (opts.progressNotes) out.thinking = { type: 'adaptive', display: 'updates' };
    const config = isRecord(out.output_config) ? out.output_config : {};
    out.output_config = { ...config, effort: STRONG_TIER_THINKING_EFFORT };
    if (typeof out.max_tokens === 'number') {
      out.max_tokens = out.max_tokens + THINKING_OUTPUT_HEADROOM_TOKENS;
    }
  } else if (inFamily(model, BETWEEN_TOOLS_OFF)) {
    if (!('thinking' in out)) out.thinking = { type: 'between_tools' };
  } else if (inFamily(model, DISABLE_ACCEPTED_DEFAULT_ON)) {
    if (!('thinking' in out)) out.thinking = { type: 'disabled' };
  }
  return out;
}
