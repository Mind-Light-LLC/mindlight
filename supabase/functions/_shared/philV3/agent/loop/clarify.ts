import type { ProviderTool, ProviderToolCall } from '../../providers/types.ts';
import type { PhilV3ClarifyOption, PhilV3ClarifyQuestion } from '../../envelope.ts';

/** The structured-clarify tool name (offered only when the caller enables it). */
export const ASK_CLARIFYING_QUESTIONS_TOOL_NAME = 'ask_clarifying_questions';

/** Producer caps for structured clarifying questions (bounded before the envelope). */
export const CLARIFY_QUESTION_CAPS = {
  maxQuestions: 3,
  minOptions: 2,
  maxOptions: 4,
  headerChars: 24,
  questionChars: 200,
  labelChars: 60,
  descriptionChars: 120,
  preambleChars: 400,
  whyChars: 100,
  fieldKeyChars: 48,
} as const;

/**
 * Ask-first v2 ceiling (org flag `phil.ask_first_v2`): never more than 6 questions on
 * ANY kind of prompt (Dishant, 2026-12-09, decision 3). A `ration` shim
 * (`clarify-question-cap` in scripts/audit/shim_registry.json): the number prices
 * output tokens and reader attention per turn, so re-tuning it is the removal condition.
 */
export const ASK_FIRST_V2_MAX_QUESTIONS = 6;

/** What one turn's clarify tool, guidance and parser allow. */
export interface ClarifyPolicy {
  /** The most questions one call keeps after parsing. */
  readonly maxQuestions: number;
  /** Ask-first v2 shape: a reason line, a suggested option and a draft field key. */
  readonly v2: boolean;
}

/** Flag off: the 3-question tool, guidance and parser exactly as before v2. */
export const LEGACY_CLARIFY_POLICY: ClarifyPolicy = {
  maxQuestions: CLARIFY_QUESTION_CAPS.maxQuestions,
  v2: false,
};

/**
 * The turn's policy from the per-org cap. Absent (flag off) is the legacy policy;
 * any number is clamped to 1 to {@link ASK_FIRST_V2_MAX_QUESTIONS}.
 */
export function resolveClarifyPolicy(questionCap: number | undefined): ClarifyPolicy {
  if (typeof questionCap !== 'number' || !Number.isFinite(questionCap)) {
    return LEGACY_CLARIFY_POLICY;
  }
  const bounded = Math.min(ASK_FIRST_V2_MAX_QUESTIONS, Math.max(1, Math.floor(questionCap)));
  return { maxQuestions: bounded, v2: true };
}

/** Lead-in when the model asked structured questions but streamed no prose. */
export const CLARIFY_FALLBACK_PREAMBLE = 'A couple of quick choices before I start:';

/** Note fed back when an `ask_clarifying_questions` call carried nothing usable. */
export const INVALID_CLARIFY_NOTE =
  'The ask_clarifying_questions call had no valid questions (each needs a header, ' +
  'a question, and 2-4 options). Either call it again with valid questions or answer directly.';

/** Appended to the system prompt ONLY when the clarify tool is offered. */
export const CLARIFY_GUIDANCE =
  'When you cannot act well without the user choosing between a few concrete options, ' +
  'call ask_clarifying_questions ONCE with 1-3 questions (prefer 1-2 focused questions, ' +
  '2-4 short options each) instead of asking in prose. Any prose you write in the same ' +
  'round becomes the lead-in above the options. Never call it when you already have enough ' +
  'context to act: ask 0 questions and act directly when the user names a specific ' +
  'integration to connect (such as Submittable, QuickBooks, or Plaid), asks for a workspace ' +
  'metric or record lookup, or asks to open a workspace view. Ask 1-2 grounded questions ' +
  'when recording an award, splitting restricted vs general funding, or drafting donor ' +
  'stewardship requires human judgment over real choices. ' +
  'A missing FACT and a missing INTENT are different gaps: a read fixes the first and can ' +
  'never fix the second, so having just looked something up is not a reason to skip the ' +
  'question. Listing what you COULD do is not acting. If you are about to write options as ' +
  'prose or as a table of choices, that is this tool: offer them as options the user can ' +
  'pick, not as text they have to answer. ' +
  // GROUNDING. Added 2026-08-25 because a well-formed generic question passes every
  // check the mechanism makes and still fails the user. "Which application?" answered
  // with Federal / Foundation / Corporate is a category quiz: the workspace holds four
  // NAMED applications, the user knows which one they mean, and inventing buckets makes
  // them translate their answer into our taxonomy. The options ARE the records.
  'GROUND THE OPTIONS IN THIS WORKSPACE. When the choice is between things that exist ' +
  'here (applications, programs, campaigns, donors, events), each option must NAME a ' +
  'real one, using the title the workspace uses. Never offer invented categories or ' +
  'generic buckets when named records exist: that makes the user translate an answer ' +
  'they already have into your taxonomy. If you cannot name them yet, read them, then ' +
  'ask. If more exist than four options allow, offer the most likely and say so in your ' +
  'lead-in rather than collapsing them into types. Only when NO record can answer the ' +
  'gap (a genuinely new thing, a tone, a length) may an option be a category, and it ' +
  'still has to be specific to what the user just asked for.';

/** The count phrase the legacy guidance carries; v2 swaps only this span. */
export const LEGACY_CLARIFY_COUNT_PHRASE =
  '1-3 questions (prefer 1-2 focused questions, 2-4 short options each)';

/**
 * Ask-first v2 count guidance. A `compensation` shim
 * (`clarify-question-count-guidance`): it steers the model to ask fewer whenever fewer
 * are enough. Delete it when the ask-first evals pass without it.
 */
function askFirstCountPhrase(maxQuestions: number): string {
  return (
    `up to ${maxQuestions} questions (ask only as many as the decision needs: 1 or 2 ` +
    'for a simple choice, or 4-6 when planning an event or creating a new record so you ' +
    'capture all the concrete details up front including specific date and start/end time, ' +
    'location, guests/capacity, admission, and logistics; 2-4 short options each)'
  );
}

/** Ask-first v2 field rules: the contract the reason, suggestion and draft key fill. */
const ASK_FIRST_FIELD_RULES =
  'For each question add `why`, one short line on why you need the answer. When one ' +
  'option is the most likely, set `recommended` to its index so the person can accept it ' +
  'in one tap. When a question fills a field of a record being drafted, set `fieldKey` to ' +
  'that field key, and never ask about a field the person already gave you. For events, ' +
  'always include an explicit date and time question (`fieldKey: "date_and_timing"`) along ' +
  'with the other missing details (venue/location, expected headcount/setup, admission/RSVP) ' +
  'so the person can pick exact dates and times right in the card.';

/** The clarify guidance for this turn's policy (legacy: {@link CLARIFY_GUIDANCE}, unchanged). */
export function clarifyGuidanceFor(policy: ClarifyPolicy): string {
  if (!policy.v2) return CLARIFY_GUIDANCE;
  const counted = CLARIFY_GUIDANCE.replace(
    LEGACY_CLARIFY_COUNT_PHRASE,
    askFirstCountPhrase(policy.maxQuestions),
  );
  return `${counted} ${ASK_FIRST_FIELD_RULES}`;
}

/** Ask-first v2 question properties: reason line, suggested option, draft field key. */
const ASK_FIRST_QUESTION_PROPERTIES: Record<string, Record<string, string>> = {
  why: {
    type: 'string',
    description: 'One short line on why you need this answer.',
  },
  recommended: {
    type: 'integer',
    description: 'Index of the option you suggest, when one is clearly most likely.',
  },
  fieldKey: {
    type: 'string',
    description: 'Key of the draft field this question fills, when it fills one.',
  },
};

/**
 * The `ask_clarifying_questions` provider tool (schema mirrors CLARIFY_QUESTION_CAPS).
 * The legacy policy (the default) builds the pre-v2 tool byte for byte.
 */
export function buildAskClarifyingQuestionsTool(
  policy: ClarifyPolicy = LEGACY_CLARIFY_POLICY,
): ProviderTool {
  if (!policy.v2) return buildClarifyTool(LEGACY_TOOL_DESCRIPTION, {});
  return buildClarifyTool(
    `Ask the user 1-${policy.maxQuestions} structured clarifying questions, each with ` +
      '2-4 short mutually exclusive options, when you need a choice before you can act. ' +
      'Ask only as many as you need. The turn ends and the user answers by tapping an ' +
      'option or typing.',
    ASK_FIRST_QUESTION_PROPERTIES,
  );
}

const LEGACY_TOOL_DESCRIPTION =
  'Ask the user 1-3 structured clarifying questions, each with 2-4 short mutually ' +
  'exclusive options, when you need a choice before you can act. The turn ends and ' +
  'the user answers by tapping an option or typing.';

function buildClarifyTool(
  description: string,
  extraQuestionProperties: Record<string, Record<string, string>>,
): ProviderTool {
  return {
    name: ASK_CLARIFYING_QUESTIONS_TOOL_NAME,
    description,
    inputSchema: {
      type: 'object',
      properties: {
        questions: {
          type: 'array',
          description: 'The clarifying questions, most important first.',
          items: {
            type: 'object',
            properties: {
              header: {
                type: 'string',
                description: 'Very short tag, e.g. "Funder".',
              },
              question: {
                type: 'string',
                description:
                  'The complete question, specific to what the user just asked. Not a ' +
                  'generic prompt for more detail.',
              },
              options: {
                type: 'array',
                description:
                  '2-4 mutually exclusive choices. When the choice is between records ' +
                  'that exist in this workspace, each option must NAME a real one as the ' +
                  'workspace titles it, never an invented category.',
                items: {
                  type: 'object',
                  properties: {
                    label: {
                      type: 'string',
                      description:
                        'Short choice text, sent verbatim as the reply. Prefer the real ' +
                        'record title over a paraphrase or a category name.',
                    },
                    description: {
                      type: 'string',
                      description: 'Optional one-line explanation.',
                    },
                  },
                  required: ['label'],
                },
              },
              ...extraQuestionProperties,
            },
            required: ['header', 'question', 'options'],
          },
        },
      },
      required: ['questions'],
    },
  };
}

/**
 * Parse + bound the model's `ask_clarifying_questions` args into envelope-ready
 * questions. Invalid entries drop (never throw); an empty result means the call
 * was unusable and the loop feeds back {@link INVALID_CLARIFY_NOTE} instead of
 * finalizing. The legacy policy (the default) keeps at most 3 and drops the v2
 * fields even when the model sends them. Exported for tests.
 */
export function parseClarifyQuestions(
  args: Record<string, unknown>,
  policy: ClarifyPolicy = LEGACY_CLARIFY_POLICY,
): PhilV3ClarifyQuestion[] {
  const rawQuestions = (args as { questions?: unknown }).questions;
  if (!Array.isArray(rawQuestions)) return [];
  const questions: PhilV3ClarifyQuestion[] = [];
  for (const raw of rawQuestions) {
    if (questions.length >= policy.maxQuestions) break;
    if (!raw || typeof raw !== 'object') continue;
    const header = boundedString(raw, 'header', CLARIFY_QUESTION_CAPS.headerChars);
    const question = boundedString(raw, 'question', CLARIFY_QUESTION_CAPS.questionChars);
    const rawOptions = (raw as { options?: unknown }).options;
    if (!header || !question || !Array.isArray(rawOptions)) continue;
    const options: PhilV3ClarifyOption[] = [];
    // Raw option index -> kept option index, so a suggestion survives a dropped option.
    const keptIndex = new Map<number, number>();
    for (let i = 0; i < rawOptions.length; i += 1) {
      if (options.length >= CLARIFY_QUESTION_CAPS.maxOptions) break;
      const opt: unknown = rawOptions[i];
      if (!opt || typeof opt !== 'object') continue;
      const label = boundedString(opt, 'label', CLARIFY_QUESTION_CAPS.labelChars);
      if (!label) continue;
      const description = boundedString(opt, 'description', CLARIFY_QUESTION_CAPS.descriptionChars);
      keptIndex.set(i, options.length);
      options.push(description ? { label, description } : { label });
    }
    if (options.length < CLARIFY_QUESTION_CAPS.minOptions) continue;
    questions.push(
      policy.v2
        ? withAskFirstFields({ header, question, options }, raw, keptIndex)
        : { header, question, options },
    );
  }
  return questions;
}

function boundedString(source: object, key: string, maxChars: number): string {
  const value = (source as Record<string, unknown>)[key];
  return typeof value === 'string' ? value.trim().slice(0, maxChars) : '';
}

const FIELD_KEY_RE = /^[a-z][a-z0-9_]*$/;

/** Keep the v2 reason, suggestion and field key, each only when well formed. */
function withAskFirstFields(
  base: PhilV3ClarifyQuestion,
  raw: object,
  keptIndex: ReadonlyMap<number, number>,
): PhilV3ClarifyQuestion {
  const why = boundedString(raw, 'why', CLARIFY_QUESTION_CAPS.whyChars);
  const fieldKey = boundedString(raw, 'fieldKey', CLARIFY_QUESTION_CAPS.fieldKeyChars);
  const rawRecommended = (raw as { recommended?: unknown }).recommended;
  const recommended =
    typeof rawRecommended === 'number' && Number.isInteger(rawRecommended)
      ? keptIndex.get(rawRecommended)
      : undefined;
  return {
    ...base,
    ...(recommended !== undefined ? { recommended } : {}),
    ...(why ? { why } : {}),
    ...(fieldKey && FIELD_KEY_RE.test(fieldKey) ? { fieldKey } : {}),
  };
}

/** The clarify tool call in a round's calls, or null (name match only when offered). */
export function clarifyCallIn(
  calls: ProviderToolCall[],
  enabled: boolean,
): ProviderToolCall | null {
  if (!enabled) return null;
  return calls.find((c) => c.name === ASK_CLARIFYING_QUESTIONS_TOOL_NAME) ?? null;
}
