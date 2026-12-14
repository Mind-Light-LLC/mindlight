/**
 * Phil assist QUICK LANE (Edge / Deno runtime). Phase 1 of the two-lane spec.
 *
 * Why it exists: on 2026-10-12 "hey phil" showed Thinking for 15 s and then replied
 * "I could not back an answer to that with your workspace records". Every assist turn
 * ran the full aware loop (perceive, model with tools, cite-or-strip), and
 * cite-or-strip removes every uncited sentence, so a greeting was stripped to nothing
 * and the turn abstained. The deterministic classifier that knows a greeting is not an
 * org question was only consulted on the no-runner fallback.
 *
 * `withQuickLane(assist)` routes BEFORE the aware loop. A turn that is only
 * conversation (a greeting, thanks, "what can you do", a general how-it-works
 * question) is answered by the existing non-factual path (`runNonFactualAnswer`) on
 * the LIGHT tier: no perceive, no tools, no record reads, zero citations, zero
 * asserted claims, and the prompt forbids org facts. It never calls the aware runner
 * and never abstains. Everything else is handed to the wrapped skill untouched, so
 * org-factual turns keep the full grounded path and its cite-or-strip.
 *
 * The router is deliberately narrower than `classifyAssistTurn`. That classifier
 * calls "Good morning, summarize spending" a capability turn because it contains a
 * greeting; routing it here would answer an org question without records. So a
 * greeting only takes the quick lane when it is the WHOLE message, and a capability
 * or general turn only when it asks what Phil can do (or how something works) in so
 * many words AND names nothing of the user's own ("our", "my", "we"). Ambiguity goes
 * deep. A capability question that does name the org ("what would you help our team
 * with?") still never abstains: the aware path answers it from the capability
 * manifest when the loop's prose is stripped (`assist.ts`, step 5b).
 *
 * NOTE: Live workspace (`buildPhilDeps`) and donor portal (`buildDonorPortalDeps`)
 * turns no longer wrap `assist` in `withQuickLane`; live turns enter the unified
 * aware ReAct loop directly so conversation retains org context, memory, and
 * `recordAccess`-scoped tools. Exported helpers remain available for direct callers
 * and unit harnesses.
 *
 * Read-only by construction: it stages nothing and writes nothing. No `any`. No em
 * dashes.
 */

import type { Skill, SkillDraft, SkillRunArgs, StreamedBlockSink } from '../mod.ts';
import { boundBlocks } from '../blocks.io.ts';
import { segmentProseForStream } from './assist.ts';
import { runNonFactualAnswer } from './assist.fallback.ts';
import { clipQuestion } from './assist.io.ts';
import { blocksFromAnswer } from './assistBlocks.io.ts';
import {
  classifyAssistTurn,
  isRealWorkOrMultiTopicRequest,
  type AssistTurnClass,
} from './assistAnswerability.io.ts';

/** The non-factual classes the quick lane answers. */
export type QuickLaneClass = Exclude<AssistTurnClass, 'org_factual'>;

/** Longest message the quick lane will take. Small talk and "what can you do" are short. */
const QUICK_LANE_MAX_CHARS = 120;

/**
 * Social phrases. A whole message made only of these (plus the fillers below) is
 * small talk. Bare acknowledgements ("ok", "sure", "yes") are deliberately absent:
 * after Phil asks "should I draft it?" they are answers that need the conversation.
 */
const SOCIAL_PHRASES: readonly string[] = [
  'good morning',
  'good afternoon',
  'good evening',
  'good day',
  'morning',
  'hello',
  'hiya',
  'howdy',
  'hey',
  'hi',
  'yo',
  'greetings',
  'thank you',
  'thanks',
  'thx',
  'ty',
  'cheers',
  'appreciate it',
  'much appreciated',
  'nice to meet you',
  'how are you',
  'how are you doing',
  'how is it going',
  'hows it going',
  'whats up',
];

/** Words that may ride along with a social phrase without making it a request. */
const SOCIAL_FILLERS: readonly string[] = [
  'phil',
  'there',
  'again',
  'so much',
  'very much',
  'a lot',
  'team',
  'all',
  'everyone',
  'and',
  'for that',
  'for the help',
  'for your help',
  'today',
];

/** Longest first, so "how are you doing" wins over "how are you". */
const SOCIAL_TOKENS = [...SOCIAL_PHRASES, ...SOCIAL_FILLERS].sort((a, b) => b.length - a.length);

/**
 * A question about what PHIL can do, asked in so many words. Same pattern as the
 * capability manifest guard in `assist.ts` (`CAPABILITY_QUESTION_RE`), kept in step
 * with it by hand until that guard moves here.
 */
const CAPABILITY_QUESTION_RE =
  /\b(?:what (?:can|could|would|will) you (?:do|help)|how (?:can|could|would) you help|what do you do|who are you|what are you|how do you work|help (?:me|us) (?:get started|set\s*up|onboard)|how (?:do|can) (?:i|we) (?:set\s*up|onboard)|(?:set\s*up|setup|onboard(?:ing)?|configure)\b.{0,24}\b(?:work\s*sp?a?ce|workpsace|account|tools?|integrations?))\b/i;

/** First-person org references. A question naming the user's own org goes deep. */
const OWN_ORG_RE = /\b(?:our|ours|my|mine|we|us)\b/i;

/** True when the whole message is greeting / thanks / pleasantry and nothing else. Pure. */
export function isSmallTalk(text: string): boolean {
  let rest = text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z]+/g, ' ')
    .trim();
  let sawSocial = false;
  while (rest.length > 0) {
    const token = SOCIAL_TOKENS.find((t) => rest === t || rest.startsWith(`${t} `));
    if (!token) return false;
    if (SOCIAL_PHRASES.includes(token)) sawSocial = true;
    rest = rest.slice(token.length).trim();
  }
  return sawSocial;
}

/**
 * Route one turn: the non-factual class the quick lane answers it as, or null when it
 * goes to the grounded deep lane. Pure, deterministic, no provider call.
 */
export function quickLaneClass(question: string): QuickLaneClass | null {
  if (question.length > QUICK_LANE_MAX_CHARS) return null;
  if (isSmallTalk(question)) return 'capability';
  if (isRealWorkOrMultiTopicRequest(question)) return null;
  if (OWN_ORG_RE.test(question)) return null;
  const turnClass = classifyAssistTurn(question);
  if (turnClass === 'capability') {
    return CAPABILITY_QUESTION_RE.test(question) ? 'capability' : null;
  }
  return turnClass === 'general' ? 'general' : null;
}

/** Start, one delta per prose segment, end: the same reveal the aware path streams. */
function emitProse(onBlockEvent: StreamedBlockSink | undefined, markdown: string): void {
  if (!onBlockEvent) return;
  onBlockEvent({ phase: 'start', index: 0, kind: 'prose' });
  for (const segment of segmentProseForStream(markdown)) {
    onBlockEvent({ phase: 'delta', index: 0, delta: segment });
  }
  onBlockEvent({ phase: 'end', index: 0 });
}

/** True when the turn carries something only the deep lane can read. */
function needsDeepLane(args: SkillRunArgs): boolean {
  if (args.recovery) return true;
  const attachments = args.ctx.extra?.attachments;
  return Array.isArray(attachments) && attachments.length > 0;
}

/** Answer a quick-lane turn on the light tier and stream it. Never abstains on a missing org. */
async function runQuickLane(
  turnClass: QuickLaneClass,
  question: string,
  args: SkillRunArgs,
): Promise<SkillDraft> {
  const draft = await runNonFactualAnswer(turnClass, question, args.provider, 'light');
  if (draft.abstained) return draft;
  args.onTextDelta?.(draft.text);
  emitProse(args.onBlockEvent, draft.text);
  return { ...draft, blocks: boundBlocks(blocksFromAnswer(draft.text, [])) };
}

/**
 * Wrap the assist skill with the quick lane. Same contract, match and commit; `run`
 * answers conversation itself and hands every other turn to the wrapped skill.
 */
export function withQuickLane(assist: Skill): Skill {
  return {
    contract: assist.contract,
    match: (message, session) => assist.match(message, session),
    run(args: SkillRunArgs): Promise<SkillDraft> {
      const question = clipQuestion(args.message.text);
      const turnClass = needsDeepLane(args) ? null : quickLaneClass(question);
      return turnClass === null ? assist.run(args) : runQuickLane(turnClass, question, args);
    },
    commit: (draft, session) => assist.commit(draft, session),
  };
}
