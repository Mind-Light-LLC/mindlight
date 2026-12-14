/**
 * Conservative client-side prompt taxonomy for analytics only — no LLM.
 * @see docs/engineering/PHIL_BUILD_AND_LAM_UX_PLAN.md
 */
export type PhilPromptIntentBucket = 'build' | 'question' | 'nav_tab' | 'other';

/** Keywords suggesting the user wants a concrete artifact / draft / structured output. */
const BUILD_PATTERN =
  /\b(create|draft|build|outline|proposal|template|design|generate|write\s+(a|an|the))\b/i;
const BUILD_NOUN_PATTERN =
  /\b(program|campaign|event|grant|budget|plan|deck|appeal|newsletter|report)\b/i;

const QUESTION_PATTERN =
  /\?|^\s*(what|why|how|when|where|who|which|can\s+you\s+explain|could\s+you\s+explain)\b/i;

const NAV_PATTERN =
  /\b(open|go\s+to|switch\s+to|take\s+me\s+to|navigate\s+to)\s+(the\s+)?(dashboard\s+)?(grants?|programs?|team|donors?|events?|campaigns?|financials?|marketing|phil(\s+ai)?|overview)\b/i;

export function inferPhilPromptIntentBucket(trimmedUserMessage: string): PhilPromptIntentBucket {
  const text = trimmedUserMessage.trim();
  if (!text) return 'other';
  if (QUESTION_PATTERN.test(text)) return 'question';
  if (NAV_PATTERN.test(text)) return 'nav_tab';
  if (
    BUILD_PATTERN.test(text) ||
    (BUILD_NOUN_PATTERN.test(text) && /\b(help\s+me|need\s+a|want\s+a)\b/i.test(text))
  ) {
    return 'build';
  }
  if (BUILD_PATTERN.test(text) && BUILD_NOUN_PATTERN.test(text)) return 'build';
  return 'other';
}
