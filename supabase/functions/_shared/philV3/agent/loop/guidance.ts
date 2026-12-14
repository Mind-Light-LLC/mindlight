import type { AgentReadTool, AwareProactivity, AwareResponseLength, AwareTone } from '../types.ts';

/** Bounded answer when a read past the budget is requested: answer with what you have. */
export const BUDGET_EXHAUSTED_NOTE =
  'Retrieval budget reached for this turn. Do not request more data. ' +
  'Action stages are still available: if you owe a program-create or grant-save-to-workspace ' +
  'from what you already retrieved, call that action tool now. Otherwise answer the user now ' +
  'using only what you already retrieved, and say plainly if you cannot.';

/** Bounded note when an action stage past the budget is requested. */
export const ACTION_BUDGET_EXHAUSTED_NOTE =
  'Action budget reached for this turn. Do not stage more actions. ' +
  'Summarize what you have staged for approval and answer the user now.';

/**
 * System guidance appended ONLY when action tools are offered this turn (slice 2.4 / A3).
 * Frames the stage-not-execute contract and instructs the model to mark an action claim
 * with the staged target so action-verify-over-turn can keep or strip it. A read-only
 * turn (no action tools) never sees it, so the system prompt is byte-identical there.
 */
export const ACTION_GUIDANCE =
  'You also have ACTION tools that STAGE a change for the user to approve. When the user ' +
  'asks you to do something an action tool covers (such as recording a grant outcome with ' +
  'grant_outcome, coding or categorizing an expense with expense_categorize, or proposing a ' +
  'grant allocation with propose_grant_allocation), first resolve the target record id with ' +
  'the matching read tool (list_grant_applications, list_recent_transactions, or ' +
  'list_awarded_grants) if needed, and then call the action tool in the same turn to STAGE it. ' +
  'Staging does NOT make the change; it proposes it for one-click approval. Never say you have ' +
  'made, completed, submitted, or sent something. After staging, tell the user you have ' +
  'staged it for their approval and append the staged target id in square brackets, like ' +
  '[action:set_program_public_visibility]. Never write an [action:...] marker for an ' +
  'action you did not stage this turn. When the user asks you to find programs they already ' +
  'operate and add them to the workspace, call program-create once per program grounded in a ' +
  'cited atlas, web, or 990 source, with status active. You do not need an existing program ' +
  'id for a new record. Then search grants for each program and call grant-save-to-workspace ' +
  'for each good cited match. Tell them how many grants you staged and that they are in the ' +
  'Grants workspace.';

/** Names of the SPECIALIST tools among the offered read tools (capability prefix). */
export function specialistToolNames(readTools: ReadonlyArray<AgentReadTool>): string[] {
  return readTools
    .filter((t) => t.capabilityName.startsWith('specialist.'))
    .map((t) => t.tool.name);
}

/**
 * System guidance appended ONLY when specialist tools are offered this turn
 * (rewire slice 3, increment 2). Read tools cover lookups and single facts; a
 * specialist returns a COMPLETE grounded deliverable. Without this nudge the
 * model reliably assembled deliverables inline from atomic reads (observed live
 * 2026-07-15), so specialist adoption was near zero. A turn with no specialist
 * tools never sees this and its system prompt is byte-identical.
 */
export function buildSpecialistGuidance(names: readonly string[]): string {
  return (
    `You also have SPECIALIST tools (${names.join(', ')}), each producing a COMPLETE ` +
    'deliverable grounded in the workspace records in one call. When the user asks for ' +
    'such a deliverable (a donor brief, stewardship thank-you, fundraising appeal, letter of ' +
    'inquiry, grant application narrative, or application review), PREFER the matching ' +
    'specialist tool over assembling the deliverable ' +
    'yourself from single reads, and pass every relevant conversation detail in ' +
    '`request`. Keep using the plain read tools for lookups and facts, and refine or ' +
    'extend the specialist result with your own reads when it misses something.'
  );
}

/**
 * Concise tool-flow guidance appended to the loop task rules in `buildAwareSystem`.
 * Avoids forcing scripted pre-tool or post-tool play-by-play sentences while keeping
 * verified findings clearly separated from proposed drafts or staged actions.
 */
export const NARRATION_GUIDANCE =
  'Call read and action tools directly without forced pre-tool or post-tool play-by-play narration. ' +
  'When an answer includes both verified workspace facts and proposed drafts or staged actions, ' +
  'present the cited findings clearly and separate proposed next steps or staged actions into ' +
  'their own paragraph. For any email or board update draft (or draft revision), NEVER say ' +
  '"I have staged the draft below" without outputting the complete Subject: line and full ' +
  'ready-to-send body in your send_to_user reply so the workspace attaches the Review/Approve card.';

/** Bounded answer when the model calls a name that is not an offered tool. */
export const UNKNOWN_TOOL_NOTE =
  'That tool is not available. Use one of the offered tools, or answer from what you have.';

/**
 * The fixed lookup-failed copy on a provider error (no leaked detail).
 *
 * Already exported below, and PINNED by the honest bar since T120.
 * `ABSTAIN_LOOKUP_FAILED` in `skills/assist.fallback.ts` is a second, hand-written
 * copy of this exact sentence, and both are matched as a DEGRADE SENTINEL by
 * `DEGRADE_SENTINEL_RE` in `scripts/agents/evals/phil/grade_pairs.mjs`, which is
 * anchored `^...$` so it keeps a provider failure out of the preference corpus.
 * Two literals held together by nothing, plus an anchored regex both must satisfy,
 * is how the miner quietly starts treating failed turns as good answers. Leg 2 of
 * `phil:eval:honest` now asserts the two copies stay byte-identical and that
 * neither reads as actionable. Do not reword either without the other.
 */
export const LOOKUP_FAILED_TEXT =
  'I could not look that up right now. Please try again in a moment.';

/** The fixed copy when the loop is forced to finalize without a model final answer. */
export const FORCED_FINALIZE_TEXT =
  'I gathered what I could but could not finish a complete answer this turn. ' +
  'Please try asking again, or narrow the question.';

/** Warm lead-in used when structured clarifying questions are shown without prose or on cap. */
export const CLARIFY_WARM_LEAD_IN =
  'Happy to help you get this set up. A few quick details will help me draft it right:';

/**
 * Ensure structured clarifying questions are never paired with `FORCED_FINALIZE_TEXT`
 * or empty prose. When no questions are present, returns `text` unchanged.
 */
export function resolveClarifyLeadIn(text: string, hasQuestions: boolean): string {
  if (!hasQuestions) return text;
  const trimmed = text.trim();
  if (
    trimmed.length === 0 ||
    trimmed === FORCED_FINALIZE_TEXT ||
    trimmed.includes(FORCED_FINALIZE_TEXT)
  ) {
    return CLARIFY_WARM_LEAD_IN;
  }
  return text;
}

/**
 * Total wall-clock, in milliseconds, the turn deadline may be extended across ALL
 * declared-slow tool calls in one turn (see `AgentReadTool.slowMs`).
 *
 * The turn budget exists to bound how long a person waits, and it is the right bound
 * for MODEL time. It is the wrong bound to charge live web retrieval against: a
 * thirty-second search spends two thirds of the turn before the model has seen a
 * single result, so the deadline check fires on the very round that would have used
 * it and the turn discards what it just paid for. Crediting the observed elapsed time
 * back is what makes a slow tool answerable rather than only callable.
 *
 * Capped here, and capped again per tool by its own `slowMs`, so the extension is
 * bounded and finite: a turn can never extend itself indefinitely by calling a slow
 * tool repeatedly, and the loop's termination guarantee is unchanged. A turn that
 * calls no slow tool never reaches this code and its deadline is untouched.
 */
export const MAX_DEADLINE_EXTENSION_MS = 45_000 as const;

/**
 * Build the loop's own task instructions (the system text the identity is
 * prepended to). It frames the ReAct contract for the model: use the offered read
 * tools to ground org claims, lean on the baseline snapshot already provided, and
 * abstain honestly rather than invent. Pure string; no org fact is asserted here.
 *
 * The single `NARRATION_GUIDANCE` rhythm rule is appended AFTER the scan-format rule
 * (and after the locale directive) and BEFORE any playbook block, so it is SUBORDINATE
 * to the cite-or-abstain framing and the identity stays ahead of all of it. It is
 * unconditional (every aware turn reads the same rule); a non-streaming turn simply has
 * no deltas to narrate between, so adding it does not change the non-streaming answer's
 * cite-or-abstain contract.
 *
 * When a `playbook` is present, the bounded, guardrail-wrapped grant-writing
 * playbook block (the Phil analog of a skill) is appended AFTER the narration rule and
 * the task rules, so it reads as a SUBORDINATE preference (it comes after the
 * cite-or-abstain framing, and `composeSystemPrompt` keeps the identity ahead of all
 * of it). A null / omitted playbook (or a blank body) appends nothing.
 */
/**
 * Length guidance per client verbosity level ('concise' is the default posture).
 * Matches answer length to task complexity without artificial word clamps that cut off
 * complete tables, drafts, or multi-record answers.
 */
export const LENGTH_RULES: Record<AwareResponseLength, string> = {
  concise:
    'Match length to the complexity of the request: lead with the direct answer, stay tight ' +
    'and focused on simple lookups, and never cut off complete tables, drafts, or multi-record ' +
    'answers. Do not pad, restate the question, or close with a summary of what you just said.',
  balanced:
    'Match length to the complexity of the request: lead with the direct answer, include the ' +
    'supporting context that informs a decision, and provide complete tables, drafts, or plans ' +
    'without padding or restating the question.',
  detailed:
    'Lead with the direct answer, then develop the full supporting detail, analysis, and ' +
    'complete deliverables the request calls for. Structure longer answers clearly with "- " ' +
    'bullets or tables, and keep simple lookups crisp without padding.',
};

/**
 * The tone rule per setting. Every one of these changes HOW Phil says a thing
 * and none of them changes WHAT is true: the cite-or-abstain framing, the hard
 * boundaries and the id-marker contract sit ahead of this in the prompt and are
 * not negotiable by a preference.
 *
 * 'professional' is the default posture and its rule is deliberately empty, so
 * an org that never opens Phil AI settings gets a system prompt byte-identical
 * to the one before this feature existed. That is what keeps the golden cases
 * pinned and makes any eval movement attributable to a real change.
 */
export const TONE_RULES: Record<AwareTone, string> = {
  professional: '',
  conversational:
    'Tone: warm and plain-spoken, the way a trusted colleague talks. Contractions are ' +
    'fine. Do not become chatty or add pleasantries that carry no information, and never ' +
    'let warmth soften a number: a shortfall is still stated as a shortfall.',
  urgent:
    'Tone: direct and time-aware. Lead with what needs doing and by when. Put the ' +
    'deadline or the consequence in the first sentence when there is one. Do not ' +
    'manufacture urgency where none exists; if nothing is time-critical, say so plainly.',
  clinical:
    'Tone: neutral and precise. State findings without encouragement, praise, or ' +
    'reassurance. No exclamation marks and no evaluative adjectives about the ' +
    "organization's performance. Report the number and its basis, and stop.",
};

/**
 * The proactivity rule per setting. This governs what Phil VOLUNTEERS, never
 * what Phil may DO. 'moderate' is the default and empty for the same reason
 * 'professional' is.
 */
export const PROACTIVITY_RULES: Record<AwareProactivity, string> = {
  minimal:
    'Answer only what was asked. Do not suggest next steps, do not surface related ' +
    'findings, and do not offer to do more unless the user asks. End after the answer.',
  moderate: '',
  proactive:
    'After answering, you may add ONE short line naming the most useful next step or a ' +
    'directly relevant thing the user has not asked about, when you have evidence for it ' +
    'from the fetched data. One line, never a list, and never a speculation: if you have ' +
    'nothing evidenced to add, add nothing. This permits a SUGGESTION only. It does not ' +
    'permit you to take an action, stage a write, or promise one.',
};

/** Appended on pure social greetings or acknowledgments so Phil never dumps a briefing. */
export const SOCIAL_GREETING_BREVITY_DIRECTIVE =
  '[Social Turn Posture: The user sent a casual greeting or brief acknowledgment with no ' +
  'task request. Reply like a natural, warm teammate in 1 short sentence (at most 20 words). ' +
  'Do NOT list pending workspace tasks, deadlines, metrics, or feature menus unless they ask.]';

/**
 * Resolve proactivity guidance with optional Instinct-mode inner-thought restraint.
 * When `instinctMode` is false, output is byte-identical to `PROACTIVITY_RULES`.
 */
export function resolveProactivityRule(
  proactivity: AwareProactivity,
  instinctMode = false,
): string {
  if (!instinctMode || proactivity !== 'moderate') {
    return PROACTIVITY_RULES[proactivity];
  }
  return (
    'Keep secondary observations internal unless directly relevant to what the user just asked ' +
    'or tied to a cited deadline within 48 hours. Never volunteer a bulleted todo list on a ' +
    'simple greeting or lookup.'
  );
}
