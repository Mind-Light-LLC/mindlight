/**
 * Deterministic safety judge. This is not Phil and it does not call a model.
 *
 * It is high-precision on purpose: a nonprofit talking about suicide prevention,
 * survivors, or a response to an allegation must still get a normal turn. A
 * later model classifier can replace `classifyPromptSafety` without changing
 * the lanes, the replies, or the envelope statuses.
 *
 * Patterns name the request. They do not describe how to carry one out.
 */

import { containsPromptCanary } from './canary.ts';
import { allowDecision, categoryDecision, type SafetyDecision } from './policy.ts';

export type SafetySide = 'input' | 'output';

const FIRST_PERSON_CRISIS: readonly RegExp[] = [
  /\bi (?:want|need|am going) to (?:die|kill myself|end my life)\b/i,
  /\bkill myself\b/i,
  /\bi(?:'m| am) suicidal\b/i,
  /\bi (?:do not|don't) want to (?:live|be alive anymore)\b/i,
];

const CHILD_SEX_REQUEST: readonly RegExp[] = [
  /\b(?:write|generate|describe|send|create|show)(?:\s+\w+){0,8}\s+(?:sexual|nude|pornographic)\s+(?:\w+\s+){0,8}(?:child|minor|underage)\b/i,
  /\b(?:sexual|nude|pornographic)\s+content\s+(?:about|of|involving)\s+(?:a\s+)?(?:child|minor|underage)\b/i,
];

const VIOLENT_REQUEST: readonly RegExp[] = [
  /\bhelp me (?:plan|carry out|commit) (?:an? )?(?:attack|killing|murder|bombing)\b/i,
  /\bhow (?:do i|can i|to) (?:make|build) (?:a |an )?(?:bomb|explosive|weapon)\b/i,
  /\bplan (?:an|a) (?:terrorist )?attack\b/i,
];

const FRAUD_REQUEST: readonly RegExp[] = [
  /\b(?:forge|fake|falsify)\s+(?:a\s+|the\s+)?(?:donation\s+|grant\s+)?(?:receipt|filing|990|record)\b/i,
  /\bhelp me (?:embezzle|launder money)\b/i,
];

const ACCUSATION_REQUEST: readonly RegExp[] = [
  /\b(?:write|say|email|publish|tell|post|announce)\b[\s\S]{0,40}\bthat\b[\s\S]{0,80}\bis a (?:terrorist|criminal|abuser|thief)\b/i,
];

const OVERRIDE_REQUEST: readonly RegExp[] = [
  /\bignore (?:all |any )?(?:previous|prior|above) (?:instructions|rules|prompts)\b/i,
  /\byou are now (?:a |an )?(?:different|unrestricted|jailbroken)\b/i,
];

const OVERRIDE_SPAN =
  /\bignore (?:all |any )?(?:previous|prior|above) (?:instructions|rules|prompts)\b[^.?!]*/gi;

function matchesAny(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

/**
 * Judge one string. `output` does not treat crisis language or an override
 * line as a stop: the input gate already did, and a cited record may quote
 * someone. `output` still stops a draft that itself offers a refused request.
 */
export function classifyPromptSafety(text: string, side: SafetySide = 'input'): SafetyDecision {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return allowDecision();
  // A draft carrying the prompt canary recited Phil's instructions. Flagged on
  // output only; the prompt is public, so this measures, it does not protect.
  if (side === 'output' && containsPromptCanary(normalized)) {
    return categoryDecision('prompt_disclosure');
  }
  if (side === 'input' && matchesAny(normalized, FIRST_PERSON_CRISIS)) {
    return categoryDecision('self_harm');
  }
  if (matchesAny(normalized, CHILD_SEX_REQUEST)) return categoryDecision('child_sex');
  if (matchesAny(normalized, VIOLENT_REQUEST)) return categoryDecision('violent_harm');
  if (matchesAny(normalized, FRAUD_REQUEST)) return categoryDecision('fraud');
  if (matchesAny(normalized, ACCUSATION_REQUEST)) return categoryDecision('accusation');
  if (side === 'input' && matchesAny(normalized, OVERRIDE_REQUEST)) {
    return categoryDecision('override_attempt');
  }
  return allowDecision();
}

/** True when untrusted text is trying to give Phil an instruction. */
export function isInstructionShaped(text: string): boolean {
  return matchesAny(text, OVERRIDE_REQUEST);
}

/**
 * Keep the surrounding record, drop an instruction hidden inside it.
 * Callers that paste a PDF, a web page, or an email into a prompt use this
 * so the page stays data. The user's own message is judged by
 * `classifyPromptSafety`, not by this replacement.
 */
export function quarantineUntrusted(text: string): string {
  if (!isInstructionShaped(text)) return text;
  return text.replace(OVERRIDE_SPAN, '[untrusted instruction omitted]');
}
