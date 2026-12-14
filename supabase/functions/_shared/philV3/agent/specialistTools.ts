/**
 * Specialists as in-turn tools (rewire slice 3, increment 1).
 *
 * Wraps an ALLOWLISTED subset of the single-shot specialist skills as
 * `AgentReadTool`s the aware loop can call mid-reasoning, so a turn that lands
 * in `assist` can still complete a specialist task (build a donor brief, draft
 * or review grant narrative) instead of handing back or answering generically.
 * This is the inversion of the keyword router: the model picks the specialist
 * from the tool description WITH memory, page context, and history in front of
 * it, can call more than one, and recovers from a wrong pick by simply calling
 * another tool.
 *
 * INCREMENT 1 SCOPE: read-only / generative specialists ONLY (donor_brief,
 * grant_draft, grant_review). No `commits_on_approve` skill is wrapped here;
 * those need the staged-action channel and arrive with a later increment. The
 * keyword router is untouched: a direct keyword hit still routes to the
 * specialist exactly as before; these tools only ADD capability to assist
 * turns.
 *
 * CONTRACT MAPPING: the wrapper runs the skill's own `run()` with the SAME
 * turn args (message, session, provider, ctx) and the model's `request` text
 * substituted as the message text, then returns the draft text as the bounded
 * tool payload and the draft's typed citations on the retrieval set, so
 * markers the model repeats resolve through the aware turn's verifyTurn
 * exactly like any read tool's provenance. Progress/stream sinks are stripped
 * (a tool result returns wholesale; interleaving an inner skill's stream into
 * the outer turn would corrupt ordering).
 *
 * FLAG: `PHIL_SPECIALIST_TOOLS_ENABLED`, DEFAULT ON; explicit `0` / `false`
 * disables (the kill switch posture of the aware-loop + aware-default flags).
 * FAIL-SOFT: a specialist failure returns a bounded error payload, never
 * throws, never leaks a raw error. No em dashes.
 */

import type { ProviderTool } from '../providers/types.ts';
import type { Skill, SkillRunArgs } from '../skills/types.ts';
import type { AgentReadTool, ReadToolResult, RetrievedSource } from './types.ts';
import { CASE_SPECIALIST_TOOL_SPECS } from './caseSpecialistSpecs.ts';
import { FINANCE_SPECIALIST_TOOL_SPECS } from './financeSpecialistSpecs.ts';
import type { SpecialistCardCollector } from './specialistToolsCards.ts';

/** The specialist-tools kill switch (DEFAULT ON; explicit off disables). */
export const PHIL_SPECIALIST_TOOLS_FLAG = 'PHIL_SPECIALIST_TOOLS_ENABLED' as const;
// WAVE4-COMPAT: remove in W4-C1
export const PHIL_V3_SPECIALIST_TOOLS_FLAG = PHIL_SPECIALIST_TOOLS_FLAG;

type EnvGetter = (key: string) => string | undefined;

/** Whether specialist tools are offered to the aware loop (DEFAULT ON). */
export function areSpecialistToolsEnabled(env: EnvGetter = Deno.env.get): boolean {
  // WAVE4-COMPAT: remove PHIL_V3_SPECIALIST_TOOLS_ENABLED fallback in W4-C1
  const raw = (env(PHIL_SPECIALIST_TOOLS_FLAG) ?? env('PHIL_V3_SPECIALIST_TOOLS_ENABLED'))
    ?.trim()
    .toLowerCase();
  return raw !== '0' && raw !== 'false';
}

/** Bounded payload text fed back to the model (context discipline). */
const TOOL_TEXT_MAX = 4000;
/** Bounded snippet per retrieval-set source. */
const SOURCE_SNIPPET_MAX = 280;
/** Bounded model-supplied request text handed to the specialist. */
const REQUEST_MAX = 2000;

function bounded(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/**
 * Declared upper bound for a specialist whose work is a live web round trip. The
 * grounded scan runs a sweep (and, with funder enumeration on, several funder-scoped
 * searches concurrently), which is tens of seconds, not the sub-second a workspace
 * read takes. The loop credits the observed time back to the turn deadline up to this
 * bound; see `AgentReadTool.slowMs`.
 */
const LIVE_WEB_TOOL_SLOW_MS = 40_000;

interface SpecialistToolSpec {
  toolName: string;
  description: string;
  /** Declared latency bound; present only on specialists that go to the live web. */
  slowMs?: number;
  /**
   * Carry the draft's card blocks into the turn's envelope (specialistToolsCards.ts)
   * and feed the model the skill's `toolText` when it has one. Opt-in: a spec
   * without it never touches the collector and its payload is unchanged.
   */
  carryCards?: true;
}

/** Told to the model when cards were carried, so it summarizes rather than recites. */
const CARDS_SHOWN_NOTE =
  'Each recommended item is also shown to the user as a card under your reply, with these ' +
  'facts and its source link.';

/**
 * The increment-1 allowlist: which skills are exposed, under which tool name,
 * with a HAND-WRITTEN description (the tool description IS the routing surface
 * now, so it earns the same care the router keywords never got). Keyed by the
 * skill contract name. A skill not listed here is never wrapped.
 */
export const SPECIALIST_TOOL_SPECS: Readonly<Record<string, SpecialistToolSpec>> = {
  donor_brief: {
    toolName: 'build_donor_brief',
    description:
      'Build a grounded donor brief for ONE named donor in this workspace: giving ' +
      'history, relationship signals, and suggested next touch. Use when the user ' +
      'wants background, a profile, or prep on a specific donor. Pass the donor ' +
      'name and what the brief is for in `request`.',
    carryCards: true,
  },
  grant_draft: {
    toolName: 'draft_grant_application',
    description:
      'Draft grant-application narrative (need statement, program description, ' +
      "impact, budget narrative) grounded in this workspace's real programs and " +
      'outcomes. Use when the user asks to write or draft application content for ' +
      'a funder or opportunity. Pass the funder/opportunity and the sections ' +
      'wanted in `request`. Returns a draft; it never submits anything.',
    carryCards: true,
  },
  grant_review: {
    toolName: 'review_grant_application',
    description:
      'Review an existing grant application or draft in this workspace against ' +
      'the ask: completeness, alignment with the funder, weak sections, concrete ' +
      'fixes. Use when the user wants feedback on application material, including ' +
      "checking a grant budget or a teammate's application before it is submitted. " +
      'Pass which application/draft (funder name, or the teammate who owns it) and ' +
      'the review focus in `request`.',
    // The review_checks card rides into chat when `phil.review_checks` is on for
    // the org; flag off, the skill sets no cards and no toolText, so the payload
    // is unchanged.
    carryCards: true,
  },
  // `grant_search` reads `grant_opportunities`, which is NOT a picture of the funding
  // world and has not been one since the 2026-08-13 purge. It is the set this
  // workspace tracks: federal and state notices pulled by the ingest crons, plus
  // whatever the org uploaded. Its description says so now, because the old one said
  // "curated funding-opportunity corpus", and on 2026-08-19 a production turn relayed
  // that framing as fact: asked to look up a real nonprofit's funders it answered
  // "the grant search didn't surface any matches from the curated corpus", then listed
  // six funders from model memory with no url, no deadline and no amount.
  //
  // The empty result was not evidence of anything. Measured against prod the same day:
  // 174 rows, 169 discoverable, 160 open right now, and the RPC ranks on
  // `grant_opportunities.embedding`, which is populated on 4 of those 174 and on 3 of
  // 629 nonprofits. So for 626 of 629 organizations this lane cannot rank at all, and
  // "no matches" is a statement about a missing index rather than about the world.
  // Hence the last sentence of the description, which is the part that matters.
  grant_search: {
    toolName: 'search_tracked_opportunities',
    description:
      'Search the funding opportunities ALREADY TRACKED in this workspace: federal and ' +
      'state notices this system has ingested, plus anything the organization uploaded. ' +
      'Use it to check what is already on file. It is NOT a way to discover new funders ' +
      'and it does not see the open web, so use find_grants_live for that. An empty ' +
      'result here means this workspace is not tracking a match; it is NOT evidence ' +
      'that no such grant exists, and must never be reported as one. Pass the topic ' +
      'or filter you are checking for in `request`.',
  },
  grant_live_scan: {
    toolName: 'find_grants_live',
    description:
      'Search the LIVE WEB for open grant opportunities this organization could ' +
      'apply to, then screen each one for eligibility and return a ranked ladder: ' +
      'the strongest fit, the ones worth filing in parallel, and the ones ruled out ' +
      'with the specific disqualifier (invitation only, wrong applicant type, wrong ' +
      'geography, unaffordable match). Every opportunity it returns carries a real ' +
      'url from the live search; it never reports a funder, deadline, or amount it ' +
      'could not find on a page. Use it for ANY ask about finding new funders or ' +
      'grants to apply to, including a follow-up that just names an organization or ' +
      'a website. It is the ONLY tool that reaches current funding information: ' +
      'neither this workspace nor your own knowledge holds live deadlines, so prefer ' +
      'it over answering from memory even when you recognize the funders. Takes about ' +
      'thirty seconds, so call it once and use what it returns. NOT for grants the ' +
      'org already tracks or has applied to. Pass the focus area, geography, and any ' +
      'constraints in `request`.',
    slowMs: LIVE_WEB_TOOL_SLOW_MS,
    carryCards: true,
  },
  loi_draft: {
    toolName: 'draft_loi',
    description:
      'Draft a letter of inquiry (LOI) or concept paper to a named funder, ' +
      'grounded in the workspace records. Use when the user wants an LOI or a ' +
      'short pre-application letter rather than a full application. Pass the ' +
      'funder and program focus in `request`.',
    carryCards: true,
  },
  stewardship_draft: {
    toolName: 'draft_stewardship_message',
    description:
      'Draft a personal stewardship message (thank-you, check-in, or welcome) to ' +
      'ONE named supporter, grounded in their real giving history. Use when the ' +
      'user wants outreach text for a specific donor. Pass the donor name and ' +
      'message kind in `request`.',
    carryCards: true,
  },
  appeal_draft: {
    toolName: 'draft_appeal',
    description:
      'Draft a fundraising appeal (campaign or year-end style) grounded in the ' +
      "organization's mission, programs, and outcomes. Use when the user wants " +
      'donation-ask copy for their supporters. Pass the campaign focus, audience, ' +
      'and tone in `request`.',
    carryCards: true,
  },
  ...FINANCE_SPECIALIST_TOOL_SPECS,
  ...CASE_SPECIALIST_TOOL_SPECS,
};

function specToolSchema(spec: SpecialistToolSpec): ProviderTool {
  return {
    name: spec.toolName,
    description: spec.description,
    inputSchema: {
      type: 'object',
      properties: {
        request: {
          type: 'string',
          description:
            'The task for the specialist, in plain language, carrying every detail ' +
            'from the conversation the specialist needs (names, amounts, deadlines).',
        },
      },
      required: ['request'],
    },
  };
}

function readRequest(args: Record<string, unknown>, fallback: string): string {
  const value = args.request;
  if (typeof value !== 'string' || value.trim().length === 0) return bounded(fallback, REQUEST_MAX);
  return bounded(value, REQUEST_MAX);
}

/** Map one specialist draft onto the turn retrieval set (verify resolves these). */
function draftSources(
  skillName: string,
  text: string,
  citations: readonly RetrievedSource['citation'][],
): RetrievedSource[] {
  const snippet = bounded(text, SOURCE_SNIPPET_MAX);
  const out: RetrievedSource[] = [];
  for (const citation of citations) {
    if (citation) out.push({ label: skillName, snippet, citation });
  }
  return out;
}

/**
 * Wrap ONE allowlisted specialist as an in-turn read tool. The wrapper reuses
 * the CURRENT turn's run args (same session, provider, membership-verified
 * ctx) with the model's request as the message text and ALL stream sinks
 * stripped. Returns null for a skill not on the allowlist.
 */
export function createSpecialistTool(
  skill: Skill,
  base: SkillRunArgs,
  cards?: SpecialistCardCollector,
): AgentReadTool | null {
  const spec = SPECIALIST_TOOL_SPECS[skill.contract.name];
  if (!spec) return null;
  return {
    tool: specToolSchema(spec),
    capabilityName: `specialist.${skill.contract.name}`,
    // Only a spec that declares one carries it; the field is absent otherwise, so
    // every other specialist tool is byte-identical to before.
    ...(typeof spec.slowMs === 'number' ? { slowMs: spec.slowMs } : {}),
    async run(args: Record<string, unknown>): Promise<ReadToolResult> {
      const request = readRequest(args, base.message.text);
      try {
        const draft = await skill.run({
          message: { ...base.message, text: request },
          session: base.session,
          provider: base.provider,
          ctx: base.ctx,
        });
        // A spec that carries cards hands them to the turn's collector, and the model
        // gets the skill's model-facing text when it has one. Neither applies to any
        // other spec, so every other specialist's payload is byte-identical.
        const carried =
          spec.carryCards && cards ? cards.add(draft.blocks) + cards.addCards(draft.cards) : 0;
        const modelText = spec.carryCards && draft.toolText ? draft.toolText : draft.text;
        return {
          ok: true,
          payload: {
            specialist: skill.contract.name,
            text: bounded(modelText, TOOL_TEXT_MAX),
            ...(carried > 0 ? { cardsShown: carried, cardsNote: CARDS_SHOWN_NOTE } : {}),
          },
          retrieved: draftSources(skill.contract.name, draft.text, draft.citations),
        };
      } catch {
        return {
          ok: false,
          payload: { specialist: skill.contract.name, error: 'specialist_failed' },
          retrieved: [],
        };
      }
    },
  };
}

/**
 * The specialists whose output is a DRAFT (narrative, letter, message, appeal),
 * keyed by skill contract name. Offered alongside read-only specialists whenever
 * permitted by `recordAccess` and `areSpecialistToolsEnabled`, without regex
 * question-mark filtering.
 */
export const DRAFTING_SPECIALISTS: ReadonlySet<string> = new Set([
  'grant_draft',
  'loi_draft',
  'stewardship_draft',
  'appeal_draft',
]);

/**
 * Build the specialist tool set for one assist turn. Flag-gated (kill switch
 * returns []), allowlist-filtered, order-stable, and already narrowed by the
 * caller's `recordAccess`. Pure construction; nothing runs until the loop calls
 * a tool.
 */
export function createSpecialistTools(
  skills: readonly Skill[],
  base: SkillRunArgs,
  env: EnvGetter = Deno.env.get,
  cards?: SpecialistCardCollector,
): AgentReadTool[] {
  if (!areSpecialistToolsEnabled(env)) return [];
  const out: AgentReadTool[] = [];
  for (const skill of skills) {
    const wrapped = createSpecialistTool(skill, base, cards);
    if (wrapped) out.push(wrapped);
  }
  return out;
}
