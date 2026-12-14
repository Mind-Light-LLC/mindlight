/**
 * Phil Core. The thin loop (Edge / Deno runtime).
 *
 * `route -> skill -> validate -> emit`, the debuggable-in-one-sitting core loop.
 * The loop:
 *   - NEVER talks to Supabase (skills own their data access),
 *   - NEVER picks a model (the provider factory and the routing slice own that),
 *   - NEVER branches on a skill name (the registry routes).
 *
 * Layers above this slice (channel ingress, full session manager) are injected
 * as ALREADY-RESOLVED inputs (`message`, `session`). The approval gate's
 * write-path is a later slice; here, governance is represented by (a) the
 * validate-phase verdict and (b) the skill's own `commit` being skipped for
 * `commits_on_approve` skills (which stage rather than commit). The loop emits a
 * `completed` envelope carrying the staged TaskActions in that case; the gate
 * slice consumes them.
 *
 * Provider selection is a single injected seam this slice: the factory takes the
 * skill's declared tier (and an optional hint) and returns a `Provider`. The
 * loop reads the returned provider's `id` for `meta.provider` and the draft's
 * `modelId` for `meta.modelId`. A turn that never reaches a provider (a
 * deterministic skill, or an abstain before the model call) reports null, so
 * null means "no model answered" rather than "not recorded".
 *
 * Target: < 300 effective lines. No `any`. No cross-runtime import.
 */

// prettier-ignore
import { buildCompletedEnvelope, buildTerminalEnvelope, type PhilEnvelope, type PhilEvidenceVerdict, type PhilHandback, type PhilRecordConsulted, type PhilSkillRef, type PhilStatus, type PhilVerifyStats } from './envelope.ts';
import { draftSafetyStop, emitReviewedContent, safetyStop } from './safety/gate.ts';
import { routedSkillMessage } from './skills/slashRouting.ts';
import { PrivateContextAccessError } from './access/privateContext.ts';
// prettier-ignore
import type { Skill, SkillCommit, SkillContext, SkillDraft, SkillMessage, SkillSession } from './skills/types.ts';
import type { Provider } from './providers/types.ts';
import { validateEvidence } from './validator.ts';
import { runArtifactGateStep } from './quality/artifactGateStep.ts';
import type { AwareToolEvent, MemoryRecallStatus } from './agent/types.ts';
import { pageContextOf } from './coreTypes.ts';
import type { PhilAuditEvent, PhilCoreDeps, TurnInput } from './coreTypes.ts';
export type {
  AuditSink,
  PhilAuditEvent,
  PhilCoreDeps,
  ProviderFactory,
  TurnInput,
} from './coreTypes.ts';
import { createTurnUsageMeter, meterProvider, type TurnUsageMeter } from './usageMeter.ts';
import { provisionalLaneOf } from './provisionalText.ts';
import { modelUpdateLaneOf } from './progressNotes.ts';
import type { StreamedProvisionalSink } from './ndjsonFrames.io.ts';
import { GRANT_WRITING_SKILL_TOOL_NAME } from './skills/grantPlaybook.io.ts';
import { buildHandback, buildTurnMeta, receiptMetaFields, type TurnReceipt } from './turnMeta.ts';

/**
 * Tool-event names the LOOP emits for UI progress, which the MODEL never called.
 * They ride the `onToolEvent` seam so the step stream can render them, but they
 * are context attachment, not tool use, and the audit trail records them apart.
 * Keep this set tiny: a name belongs here only when nothing sampled it.
 */
const SYNTHETIC_TOOL_EVENTS: ReadonlySet<string> = new Set([GRANT_WRITING_SKILL_TOOL_NAME]);

/** Copy the loop emits when no skill routes. Tuned to invite the missing context. */
export const PHIL_CLARIFY_TEXT =
  'I need a bit more context to help with that. What would you like me to do?';

/**
 * The universal-fallback skill name the loop hands a recoverable abstain back to.
 * This is the ONE place the loop names a skill, and it names the FALLBACK, not a
 * specialist: routing still belongs to the registry (a specialist never wins by a
 * name branch here). The registry registers `assist` LAST as `match() => true`, so
 * fetching it by name is the deterministic way to re-run the turn through the aware
 * loop WITHOUT re-classifying into the same specialist. Kept as a const (not a
 * literal) so the purity scan that forbids day-one specialist names in core.ts
 * stays satisfied; `assist` is the fallback, not one of those specialists.
 */
const ASSIST_SKILL_NAME = 'assist';

/**
 * The effective skill + draft + provider the validate / commit / emit tail runs
 * over. On a normal turn it is the routed skill's own triple; on a recoverable
 * handback it is `assist`'s triple (with assist's own re-resolved provider).
 */
interface RoutedTurn {
  skill: Skill;
  draft: SkillDraft;
  provider: Provider;
  /**
   * The specialist that abstained recoverably and was answered for by `assist`,
   * with its own reason, so the envelope can say who stepped back and why. Null
   * on every turn that ran no handback (the byte-identical default).
   */
  handback: PhilHandback | null;
}

function skillRef(skill: Skill): PhilSkillRef {
  return {
    name: skill.contract.name,
    version: skill.contract.version,
    approvalClass: skill.contract.approvalClass,
  };
}

/**
 * Phil Core. Construct once per process with its deps; call `turn()` per message.
 */
export class PhilCore {
  #deps: PhilCoreDeps;
  #now: () => number;

  constructor(deps: PhilCoreDeps) {
    this.#deps = deps;
    this.#now = deps.now ?? (() => Date.now());
  }

  async turn(input: TurnInput): Promise<PhilEnvelope> {
    const startedAt = this.#now();
    const { message, session, ctx, onToolEvent, onTextDelta, onBlockEvent } = input;

    // Safety lanes run before routing, tools, and the model. A support or
    // denial reply is fixed copy. Knowledge abstain still belongs to the skill.
    const inputStop = safetyStop(message.text, 'input');
    if (inputStop) {
      return this.#emitTerminal({
        status: inputStop.status,
        text: inputStop.text,
        skill: null,
        session,
        ctx,
        startedAt,
        approvalClass: null,
        reason: inputStop.reason,
      });
    }

    // Accumulate the tool names invoked this turn (one entry per `start` event)
    // for the audit trail, while forwarding every event to the caller's sink
    // unchanged. Purely additive: a turn that runs no tools accumulates nothing.
    //
    // SYNTHETIC events are partitioned out as of 2026-08-04. The grant playbook
    // read rides this same `onToolEvent` seam so the client can render a
    // "Reading grant writing skill..." row, but the MODEL never called it: the
    // loop emits it when a playbook is injected into the system prompt, before
    // sampling. Counting it as a tool call made the audit trail claim a grant
    // tool ran on 1,744 of 1,838 turns (95%) on prod, burying the real tool use
    // underneath it. The UI forward below is unchanged, so the row still renders.
    const toolsCalled: string[] = [];
    const contextAttached: string[] = [];
    const observeToolEvent = (event: AwareToolEvent): void => {
      if (event.phase === 'start') {
        if (SYNTHETIC_TOOL_EVENTS.has(event.toolName)) contextAttached.push(event.toolName);
        else toolsCalled.push(event.toolName);
      }
      onToolEvent?.(event);
    };
    const observedInput: TurnInput = {
      ...input,
      onToolEvent: observeToolEvent,
      onTextDelta: undefined,
      onBlockEvent: undefined,
    };
    // The provisional lane, when the stream advertised one on its text sink. Only a
    // skill that opts in (assist) uses it; reviewed prose still waits for step 6.
    const onProvisionalText = provisionalLaneOf(input.onTextDelta);

    // Meter every provider call this turn (whichever skill makes it, including
    // an assist handback) so `meta.tokens`, the audit row, and the monthly usage
    // rollup never miss usage a skill did not capture in its draft. Turn-scoped
    // by construction: PhilCore is one-per-process, so this NEVER lives on the
    // instance.
    const usageMeter = createTurnUsageMeter();

    // (3) route: registry only; no embedded business logic.
    const skill = await this.#deps.registry.route(message, session);
    if (!skill) {
      return this.#emitTerminal({
        status: 'clarify',
        text: PHIL_CLARIFY_TEXT,
        skill: null,
        session,
        ctx,
        startedAt,
        approvalClass: null,
        reason: null,
      });
    }

    // (3b) The routed skill sees its request, not the token that selected it.
    //
    // A skill that lifts a subject out of the sentence (donor_brief resolving a
    // donor name, program_health naming a program) would otherwise read
    // "/donor-brief Maria Alvarez" and carry the token into the query. Stripping
    // is scoped to the skill that CLAIMED this token, so a message that merely
    // begins with an unrelated slash reaches its skill untouched, and skills
    // that strip for themselves (recipes, skill_builder) are unaffected because
    // `stripLeadingSlashToken` is idempotent on already-stripped text.
    const routedMessage = routedSkillMessage(message, skill);

    // (4) provider: resolve by the skill's declared tier (+ optional hint). The
    // loop never names a model; the factory and the routing slice own that.
    const provider = meterProvider(
      this.#deps.providerFactory(skill.contract.tier, ctx.providerHint),
      usageMeter,
    );

    // (5) run: the skill owns prompt assembly, source fetch, model call.
    const draft: SkillDraft = await skill.run({
      message: routedMessage,
      session,
      provider,
      ctx,
      onToolEvent: observeToolEvent,
      onProvisionalText,
      // Progress notes ride the stream's text sink like the provisional lane.
      onModelUpdate: modelUpdateLaneOf(input.onTextDelta),
      onBeat: input.onBeat,
    });

    // (5a) handback: a RECOVERABLE abstain from a NON-assist specialist (a
    // data/context miss the general aware loop might still ground) is handed back
    // to `assist` ONCE, bypassing the registry so it does not re-classify into the
    // same specialist. A terminal abstain, or an abstain already from `assist`, is
    // left untouched. When assist itself abstains/errors, we keep the original
    // specialist abstain so the user always gets a response. The returned triple
    // then flows through the SAME validate / commit / emit tail below.
    const routed = await this.#maybeHandBackToAssist({
      skill,
      draft,
      provider,
      input: observedInput,
      usageMeter,
      onProvisionalText,
    });

    // Skill chose to abstain (an `abstainWhen` condition fired) and no handback
    // recovered it (terminal abstain, assist-origin abstain, or assist also
    // abstained / errored and we fell back to the original specialist text).
    // The fields every terminal emit below shares. Read once: no model call
    // happens after `routed` is settled, so the meter and the draft are final.
    const terminal = {
      skill: skillRef(routed.skill),
      session,
      ctx,
      startedAt,
      approvalClass: routed.skill.contract.approvalClass,
      tokens: usageMeter.totals() ?? routed.draft.tokens ?? null,
      model: routed.draft.modelId ?? null,
      tools: toolsCalled,
      contextAttached,
      toolsOffered: routed.draft.toolsOffered,
      recordsConsulted: routed.draft.recordsConsulted,
      handback: routed.handback,
      memoriesRecalled: routed.draft.memoriesRecalled,
      memoryRecallStatus: routed.draft.memoryRecallStatus,
      orgClock: routed.draft.observedClock ?? null,
      verify: routed.draft.verify ?? null,
      subAgent: routed.draft.subAgent,
    };
    // A draft that offers a refused request is replaced before commit. Quoted
    // crisis language in a record is not a stop; see classify.ts `output`.
    const outputStop = draftSafetyStop(routed.draft);
    if (outputStop) {
      return this.#emitTerminal({
        ...terminal,
        skill: null,
        approvalClass: null,
        status: outputStop.status,
        text: outputStop.text,
        reason: outputStop.reason,
      });
    }
    if (routed.draft.abstained) {
      return this.#emitTerminal({
        ...terminal,
        status: 'abstained',
        text: routed.draft.abstained.reason,
        reason: routed.draft.abstained.reason,
        providerError: routed.draft.providerError ?? null,
      });
    }

    // (6) validate: evidence gate. A factual emit without citations is blocked.
    const validated = await validateEvidence({
      contract: routed.skill.contract,
      draft: routed.draft,
      resolveCitation: this.#deps.resolveCitation,
      resolveCitationValue: this.#deps.resolveCitationValue,
    });
    if (!validated.ok) {
      // The validator's reason is an internal enforcement string; keep it in
      // `reason` for the audit trail but never as the user-facing reply.
      return this.#emitTerminal({
        ...terminal,
        status: 'blocked',
        text:
          'I found an answer, but I could not back it with your workspace records, ' +
          'so I am not going to state it as fact. Try again in a moment, or ask in ' +
          'a more specific way and I will pull the cited version.',
        reason: validated.reason,
        verdict: validated.verdict,
      });
    }

    // (6b) High-risk artifact gate. A grant draft, an LOI, an appeal or an
    // outbound letter is evaluated by deterministic, evidence-bearing checks in
    // THIS run before it may become a committed row, a card or a block. The
    // step re-digests the exact bytes about to stage, so a receipt for other
    // bytes authorizes nothing. Anything but a completed, current, same-run
    // pass blocks: no commit, no cards, no blocks, an honest envelope with a
    // stable reason. A pass changes nothing about approval. Details in
    // quality/artifactGateStep.ts; the closed action set is classified there.
    const gate = await runArtifactGateStep({
      skillName: routed.skill.contract.name,
      draft: routed.draft,
      validatedCitations: validated.citations,
      valueFidelityOk: validated.verdict.valueFidelity.ok,
      correlationId: ctx.runId ?? session.id,
      now: this.#now,
      onEvent: input.onArtifactEval,
    });
    if (gate.kind === 'block') {
      return this.#emitTerminal({
        ...terminal,
        status: 'blocked',
        text: gate.text,
        reason: gate.reason,
        verdict: validated.verdict,
      });
    }
    const gated = gate.kind === 'pass' ? gate.draft : routed.draft;
    const gateReason = gate.kind === 'pass' ? gate.reason : null;

    // (7) governance: `commits_on_approve` skills STAGE (no commit here); the
    // approval-gate slice consumes the staged TaskActions. Other classes commit.
    let committed: SkillCommit;
    if (routed.skill.contract.approvalClass === 'commits_on_approve') {
      committed = {
        text: gated.text,
        citations: validated.citations,
        taskActions: gated.taskActions ?? [],
        draftAction: gated.draftAction ?? null,
        cards: gated.cards ?? [],
        blocks: gated.blocks ?? undefined,
      };
    } else {
      committed = await routed.skill.commit({ ...gated, citations: validated.citations }, session);
    }

    // (8) audit + emit. `provider` is the EFFECTIVE provider (re-resolved for
    // assist's own tier on a handback), so `meta.provider` reflects who answered.
    const meta = buildTurnMeta({
      runId: ctx.runId,
      sessionId: session.id,
      channel: session.channel,
      provider: routed.provider.id,
      modelId: routed.draft.modelId ?? null,
      latencyMs: this.#now() - startedAt,
      tokens: usageMeter.totals() ?? routed.draft.tokens ?? null,
      orgClock: routed.draft.observedClock ?? null,
      verify: routed.draft.verify ?? null,
      receipt: {
        toolsOffered: routed.draft.toolsOffered ?? null,
        toolsCalled,
        recordsConsulted: routed.draft.recordsConsulted ?? null,
        handback: routed.handback,
        subAgent: routed.draft.subAgent,
      },
    });
    await this.#safeAudit({
      runId: ctx.runId,
      sessionId: session.id,
      channel: session.channel,
      skill: routed.skill.contract.name,
      status: 'completed',
      reason: gateReason,
      durationMs: meta.latencyMs,
      pageContext: pageContextOf(ctx),
      approvalClass: routed.skill.contract.approvalClass,
      tokens: usageMeter.totals() ?? routed.draft.tokens ?? null,
      model: routed.draft.modelId ?? null,
      tools: toolsCalled,
      toolsOffered: routed.draft.toolsOffered,
      memoriesRecalled: routed.draft.memoriesRecalled,
      memoryRecallStatus: routed.draft.memoryRecallStatus,
    });

    emitReviewedContent(
      committed.text,
      committed.blocks ?? routed.draft.blocks,
      onTextDelta,
      onBlockEvent,
    );
    return buildCompletedEnvelope({
      skill: skillRef(routed.skill),
      message: {
        text: committed.text,
        reasoningSummary: routed.draft.reasoningSummary ?? null,
        evidence: { citations: committed.citations, verdict: validated.verdict },
        blocks: committed.blocks ?? routed.draft.blocks ?? undefined,
        ...(routed.draft.sendToUser ? { sendToUser: routed.draft.sendToUser } : {}),
      },
      artifacts: {
        taskActions: committed.taskActions,
        draftAction: committed.draftAction,
        // Cards default `[]` for every non-card skill (a non-card turn is
        // unchanged). A read_only skill's commit() may not set cards, so fall
        // back to the validated draft cards the card-builder already bounded.
        cards: committed.cards ?? routed.draft.cards ?? [],
        // Structured clarifying questions (already bounded by the loop's producer
        // caps). Read from the draft: commit() predates the field and questions
        // carry no side effects. Absent on every answering turn.
        questions: routed.draft.clarifyQuestions,
        // Grounded follow-up prompts (max 3) for completed turns; omitted when empty.
        followUps: routed.draft.followUps,
        workspaceActions: routed.draft.workspaceActions,
      },
      meta,
    });
  }

  /**
   * Hand a RECOVERABLE specialist abstain back to the `assist` aware loop ONCE.
   *
   * Returns the EFFECTIVE `(skill, draft, provider)` the tail should process:
   *   - Not an abstain, OR a terminal (non-recoverable) abstain, OR an abstain
   *     already FROM `assist`: returns the original triple unchanged (today's
   *     behavior; byte-identical for every non-recoverable path).
   *   - A recoverable abstain from a non-assist specialist: fetches `assist` from
   *     the registry by name (BYPASSING routing so it does not re-classify into the
   *     same specialist), re-resolves a provider for assist's own tier, and runs
   *     assist. If assist produces a usable (non-abstain) draft, returns assist's
   *     triple. If assist is absent, throws, or itself abstains, falls back to the
   *     ORIGINAL specialist abstain so the user always gets a response.
   *
   * Loop-safe by construction: it hands back AT MOST ONCE (assist's own draft is
   * returned directly, never re-fed through this method) and NEVER from `assist`
   * (the early return covers an assist-origin abstain, and assist's `match` is the
   * universal fallback, so there is nothing below it to hand back to).
   */
  async #maybeHandBackToAssist(args: {
    skill: Skill;
    draft: SkillDraft;
    provider: Provider;
    input: TurnInput;
    /** The turn's usage meter, so the handback's assist calls are counted too. */
    usageMeter: TurnUsageMeter;
    /** The provisional lane, so a handed-back assist can stream too. */
    onProvisionalText?: StreamedProvisionalSink;
  }): Promise<RoutedTurn> {
    const { skill, draft, provider, input, usageMeter, onProvisionalText } = args;
    const original: RoutedTurn = { skill, draft, provider, handback: null };

    // Not a recoverable handback case: terminal abstain, no abstain, or the
    // abstain is already assist's. Leave the triple exactly as it was.
    if (!draft.abstained || draft.abstained.recoverable !== true) return original;
    if (skill.contract.name === ASSIST_SKILL_NAME) return original;

    const assist = this.#deps.registry.get(ASSIST_SKILL_NAME);
    if (!assist) return original;

    // Re-resolve a provider for assist's OWN tier (assist is `balanced`; the
    // specialist may have been `light`), so the model call + meta.provider are
    // assist's. Then run assist directly, bypassing the registry route.
    const assistProvider = meterProvider(
      this.#deps.providerFactory(assist.contract.tier, input.ctx.providerHint),
      usageMeter,
    );
    let assistDraft: SkillDraft;
    try {
      assistDraft = await assist.run({
        recovery: { skillName: skill.contract.name, reason: draft.abstained.reason },
        message: input.message,
        session: input.session,
        provider: assistProvider,
        ctx: input.ctx,
        onToolEvent: input.onToolEvent,
        onTextDelta: input.onTextDelta,
        onBlockEvent: input.onBlockEvent,
        onBeat: input.onBeat,
        onProvisionalText,
      });
    } catch (error) {
      if (error instanceof PrivateContextAccessError) throw error;
      // Assist threw: fall back to the original specialist abstain (terminal).
      return original;
    }

    // Assist also abstained: fall back to the original specialist abstain text so
    // the message is the specialist's framing, not assist's generic copy.
    if (assistDraft.abstained) return original;

    // Assist recovered the turn: process assist's draft + provider through the tail,
    // carrying the specialist's own reason so the envelope does not lose it.
    return {
      skill: assist,
      draft: assistDraft,
      provider: assistProvider,
      handback: buildHandback(skill.contract.name, draft.abstained.reason),
    };
  }

  async #emitTerminal(args: {
    status: Exclude<PhilStatus, 'completed'>;
    text: string;
    skill: PhilSkillRef | null;
    session: SkillSession;
    ctx: SkillContext;
    startedAt: number;
    approvalClass: Skill['contract']['approvalClass'] | null;
    reason: string | null;
    verdict?: PhilEvidenceVerdict;
    /** Optional turn telemetry (tokens consumed / model / tools) for the audit trail. */
    tokens?: PhilAuditEvent['tokens'];
    model?: string | null;
    tools?: string[];
    /** Loop-attached context (not model tool calls); recorded apart from `tools`. */
    contextAttached?: string[];
    toolsOffered?: string[];
    /** Records each read fed the model (aware path), for the envelope receipt. */
    recordsConsulted?: PhilRecordConsulted[];
    /** The specialist handback that preceded this terminal, if any. */
    handback?: PhilHandback | null;
    memoriesRecalled?: number | null;
    memoryRecallStatus?: MemoryRecallStatus;
    /** The org clock the aware turn started reading at; null when unknown. */
    orgClock?: number | null;
    /** The verifier accounting for the turn; null when it never ran. */
    verify?: PhilVerifyStats | null;
    /** The sub-agent that ran this turn, so a refused answer still names it. */
    subAgent?: TurnReceipt['subAgent'];
    /** The provider failure behind an abstain. Audit only, never on the envelope. */
    providerError?: PhilAuditEvent['providerError'];
  }): Promise<PhilEnvelope> {
    await this.#safeAudit({
      runId: args.ctx.runId,
      sessionId: args.session.id,
      channel: args.session.channel,
      skill: args.skill?.name ?? null,
      status: args.status,
      reason: args.reason,
      durationMs: this.#now() - args.startedAt,
      pageContext: pageContextOf(args.ctx),
      approvalClass: args.approvalClass,
      tokens: args.tokens ?? null,
      model: args.model ?? null,
      tools: args.tools ?? [],
      contextAttached: args.contextAttached ?? [],
      toolsOffered: args.toolsOffered,
      memoriesRecalled: args.memoriesRecalled,
      memoryRecallStatus: args.memoryRecallStatus,
      providerError: args.providerError ?? null,
    });
    return buildTerminalEnvelope({
      status: args.status,
      text: args.text,
      skill: args.skill,
      verdict: args.verdict,
      meta: {
        runId: args.ctx.runId,
        sessionId: args.session.id,
        channel: args.session.channel,
        // Mirrors the audit event one call above, which has always recorded
        // `args.model`. A terminal turn that never reached a provider passes
        // nothing and stays null, so null still means "no model answered this
        // turn" rather than "not recorded".
        modelId: args.model ?? null,
        provider: null,
        latencyMs: this.#now() - args.startedAt,
        tokens: args.tokens ?? null,
        orgClock: args.orgClock ?? null,
        verify: args.verify ?? null,
        ...receiptMetaFields({
          toolsOffered: args.toolsOffered ?? null,
          toolsCalled: args.tools ?? [],
          recordsConsulted: args.recordsConsulted ?? null,
          handback: args.handback ?? null,
          subAgent: args.subAgent,
        }),
      },
    });
  }

  async #safeAudit(event: PhilAuditEvent): Promise<void> {
    try {
      await this.#deps.audit.write(event);
    } catch {
      // Audit failures must never break a turn. The real sink logs its own error.
    }
  }
}

// WAVE4-COMPAT: remove in W4-C1
export { PHIL_CLARIFY_TEXT as PHIL_V3_CLARIFY_TEXT, type PhilAuditEvent as PhilV3AuditEvent };
