/**
 * Canonical Phil turn posture resolver (Edge / Deno runtime).
 *
 * Unifies greeting, capability-meta, onboarding, read, and act classification
 * into one typed decision so pure social turns ("hey", "thanks", "got it")
 * never inherit full tool catalogs or dump unsolicited workspace briefings.
 *
 * Pure module. Zero I/O. Zero `any`. Zero em dashes.
 */

import { classifyTurnIntent, type TurnIntent } from '../philV3/agent/turnIntent.ts';

export type PhilTurnPosture = 'social' | 'capability_meta' | 'onboarding' | 'read' | 'act';

export type ExtendedTurnIntent = 'social' | TurnIntent;

export interface TurnPostureInput {
  readonly question: string;
  readonly cleanQuestion: string;
  readonly medium?: string;
  readonly hasAttachments: boolean;
  readonly fastVoiceGreeting: boolean;
  readonly fastTypedSocial: boolean;
  readonly fastCapabilityTurn: boolean;
  readonly fastOnboarding: boolean;
  /** When true (`phil.instinct_v1`), only unmistakable 1-2 word pure social acks strip tools. */
  readonly instinctEnabled?: boolean;
}

export interface TurnPostureDecision {
  readonly posture: PhilTurnPosture;
  readonly stripAllTools: boolean;
  readonly stripActionTools: boolean;
  readonly maxTokensOverride: number | null;
  readonly loopCapOverride: number | null;
  readonly injectSocialBrevityDirective: boolean;
}

export const FAST_TYPED_SOCIAL_MAX_TOKENS = 180;
export const FAST_VOICE_SOCIAL_MAX_TOKENS = 200;
export const FAST_CAPABILITY_POSTURE_MAX_TOKENS = 280;

const PURE_SOCIAL_PHRASE =
  '(?:hey|hi|hello|yo|howdy|sup|good\\s+(?:morning|afternoon|evening)|morning|afternoon|evening|thanks|thank\\s+you|thx|ty|got\\s+it|sounds\\s+good|makes\\s+sense|perfect|awesome|great|cool|ok|okay|ack|acknowledged|appreciate\\s+it|much\\s+appreciated|nice\\s+to\\s+meet\\s+you|see\\s+ya|bye|later)(?:\\s+(?:phil|team|there|man|so\\s+much|very\\s+much|a\\s+lot|for\\s+that|for\\s+your\\s+help))*';

const PURE_SOCIAL_RE = new RegExp(
  `^${PURE_SOCIAL_PHRASE}(?:[,!.;\\s]+${PURE_SOCIAL_PHRASE})*[!.,\\s]*$`,
  'i',
);

const BRIEF_SOCIAL_SINGLE_WORDS = new Set([
  'hi',
  'hey',
  'hello',
  'yo',
  'howdy',
  'sup',
  'morning',
  'afternoon',
  'evening',
  'thanks',
  'thx',
  'ty',
  'ok',
  'okay',
  'ack',
  'acknowledged',
  'cool',
  'great',
  'awesome',
  'perfect',
  'bye',
  'later',
]);

const BRIEF_SOCIAL_TWO_WORD_PHRASES = new Set([
  'hi phil',
  'hey phil',
  'hello phil',
  'hi there',
  'hey there',
  'hello there',
  'good morning',
  'good afternoon',
  'good evening',
  'thank you',
  'thanks phil',
  'got it',
  'sounds good',
  'makes sense',
  'appreciate it',
  'much appreciated',
  'see ya',
]);

const CONNECTOR_OR_VENDOR_POSTURE_RE =
  /\b(?:connect(?:ing|ion|or|ors)?|integrat(?:e|ing|ion|ions)|log\s*in(?:\s+to)?|log\s+into|sign\s*in(?:\s+to)?|sign\s+into|submittable|quickbooks|qbo|plaid|givebutter|salesforce|bloomerang|google\s+drive|gmail|stripe|eventbrite|instrumentl)\b/i;

function normalizePrompt(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * True only for unmistakable 1-2 word pure social greetings or acknowledgments
 * (e.g. "hi", "hello", "thanks", "hey phil", "good morning", "got it").
 */
export function isBriefPureSocialUtterance(text: string): boolean {
  if (typeof text !== 'string') return false;
  const normalized = normalizePrompt(text);
  if (normalized.length === 0 || normalized.length > 40) return false;
  if (normalized.includes('?') || normalized.includes(';') || normalized.includes('\n')) {
    return false;
  }
  const stripped = normalized.replace(/^[!.,\s]+|[!.,\s]+$/g, '').replace(/[,!.;]+/g, ' ');
  const words = stripped.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return BRIEF_SOCIAL_SINGLE_WORDS.has(words[0]);
  }
  if (words.length === 2) {
    return BRIEF_SOCIAL_TWO_WORD_PHRASES.has(`${words[0]} ${words[1]}`);
  }
  return false;
}

/** True only for standalone greetings, thanks, or brief acknowledgments with no task request. */
export function isPureSocialUtterance(text: string): boolean {
  if (typeof text !== 'string') return false;
  const normalized = normalizePrompt(text);
  if (normalized.length === 0 || normalized.length > 80) return false;
  if (normalized.includes('?')) return false;
  return PURE_SOCIAL_RE.test(normalized);
}

/** Extended intent classifier that separates pure social turns from read/act turns. */
export function classifyExtendedTurnIntent(text: string): ExtendedTurnIntent {
  if (isPureSocialUtterance(text)) return 'social';
  return classifyTurnIntent(text);
}

/** Resolve unified turn posture and tool/token bounds for one aware turn. */
export function resolveTurnPosture(input: TurnPostureInput): TurnPostureDecision {
  if (input.instinctEnabled) {
    // Model-first agency (`phil.instinct_v1`): only strip tools on unmistakable
    // 1-2 word pure social greetings/acks. Ambiguous, setup, capability, connector,
    // and multi-part prompts keep full access to scoped tools so Phil decides his plan.
    if (!input.hasAttachments && isBriefPureSocialUtterance(input.cleanQuestion)) {
      return {
        posture: 'social',
        stripAllTools: true,
        stripActionTools: true,
        maxTokensOverride: input.fastVoiceGreeting
          ? FAST_VOICE_SOCIAL_MAX_TOKENS
          : FAST_TYPED_SOCIAL_MAX_TOKENS,
        loopCapOverride: 1,
        injectSocialBrevityDirective: true,
      };
    }

    const posture: PhilTurnPosture =
      !input.hasAttachments && input.fastCapabilityTurn
        ? 'capability_meta'
        : !input.hasAttachments && input.fastOnboarding
          ? 'onboarding'
          : classifyTurnIntent(input.cleanQuestion);
    return {
      posture,
      stripAllTools: false,
      stripActionTools: false,
      maxTokensOverride: null,
      loopCapOverride: null,
      injectSocialBrevityDirective: false,
    };
  }

  const isPureSocial =
    !input.hasAttachments &&
    (input.fastVoiceGreeting ||
      input.fastTypedSocial ||
      isPureSocialUtterance(input.cleanQuestion));

  if (isPureSocial) {
    return {
      posture: 'social',
      stripAllTools: true,
      stripActionTools: true,
      maxTokensOverride: input.fastVoiceGreeting
        ? FAST_VOICE_SOCIAL_MAX_TOKENS
        : FAST_TYPED_SOCIAL_MAX_TOKENS,
      loopCapOverride: 1,
      injectSocialBrevityDirective: true,
    };
  }

  if (
    !input.hasAttachments &&
    input.fastCapabilityTurn &&
    !CONNECTOR_OR_VENDOR_POSTURE_RE.test(input.cleanQuestion)
  ) {
    return {
      posture: 'capability_meta',
      stripAllTools: true,
      stripActionTools: true,
      maxTokensOverride: FAST_CAPABILITY_POSTURE_MAX_TOKENS,
      loopCapOverride: 1,
      injectSocialBrevityDirective: false,
    };
  }

  if (!input.hasAttachments && input.fastOnboarding) {
    return {
      posture: 'onboarding',
      stripAllTools: false,
      stripActionTools: true,
      maxTokensOverride: null,
      loopCapOverride: 4,
      injectSocialBrevityDirective: false,
    };
  }

  const intent = classifyTurnIntent(input.cleanQuestion);
  return {
    posture: intent,
    stripAllTools: false,
    stripActionTools: false,
    maxTokensOverride: null,
    loopCapOverride: null,
    injectSocialBrevityDirective: false,
  };
}
