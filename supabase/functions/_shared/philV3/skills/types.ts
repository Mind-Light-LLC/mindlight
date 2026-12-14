/**
 * Phil Skill contract (Edge / Deno runtime).
 *
 * Every capability is a NAMED SKILL with an explicit, declarative contract
 * (Phil skill spec section 7): inputs, source tables, outputs, evidence,
 * approval class, side effects, abstain conditions. The contract is metadata the
 * registry, the validator, and the eval harness read WITHOUT running the skill;
 * `run()` / `commit()` are the runtime methods the loop calls.
 *
 * `approvalClass` IS `LamRiskClass` from the Edge LAM mirror, NOT a new enum.
 * `read_only` is the spec's `auto_safe`. Skills emit LAM `TaskActionV1[]`; there
 * is NO duplicate TaskAction shape anywhere in Phil.
 *
 * No cross-runtime import. No `any`.
 */

import type { RecoveryContext } from '../agent/answerAdmission.ts';
import type { PhilDeliveryBeat } from '../../phil/deliveryBeats.ts';
import type { LamRiskClass } from '../../lam/riskPolicy.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import type { PhilV3Citation } from '../citation.ts';
import type {
  PhilV3Block,
  PhilV3Card,
  PhilV3ClarifyQuestion,
  PhilV3SendToUserMeta,
  PhilV3SubAgent,
  PhilV3VerifyStats,
  PhilV3WorkspaceAction,
} from '../envelope.ts';
import type {
  AwareHistoryTurn,
  AwareTokenUsage,
  AwareToolEvent,
  MemoryRecallStatus,
} from '../agent/types.ts';
import type { RecordConsulted } from '../agent/recordsConsulted.ts';
import type { Provider, ProviderId } from '../providers/types.ts';
import type { StreamedBlockSink, StreamedProvisionalSink } from '../ndjsonFrames.io.ts';
import type { ModelUpdateSink } from '../progressNotes.ts';
import type { SkillWorkspace } from './workspace.ts';

/**
 * Routing/cost tier a skill declares (Phil spec section 9). The skill names a
 * tier, never a model; the routing slice resolves tier -> provider+model. A tier
 * is a model-cost label and is NEVER connected to a nonprofit's plan or trust.
 */
export type SkillTier = 'light' | 'balanced' | 'strong';

/** Phil approval class === LAM risk class. `read_only` == spec `auto_safe`. */
export type SkillApprovalClass = LamRiskClass;

/**
 * A source table / corpus the skill reads. Free-form table name plus the access
 * mode, so the contract self-documents its blast radius and the eval harness can
 * assert "this read-only skill declared no write".
 */
export interface SkillSource {
  table: string;
  access: 'read' | 'write';
  /** Optional note (e.g. "via match_grant_opportunities RPC"). */
  via?: string;
}

/**
 * The DECLARATIVE contract. Pure data: safe to serialize, diff, and assert in
 * evals. Mirrors the Phil skill spec section 7
 * `{ name, version, tier, inputs, sources, outputs, evidence, approvalClass,
 *    sideEffects, abstainWhen }`.
 */
export interface SkillContract {
  name: string;
  version: string;
  tier: SkillTier;
  /**
   * Human label for the composer menu and the Settings catalog ("Donor brief").
   * The contract, not a client-side lookup, so a new skill cannot ship nameless.
   */
  label: string;
  /**
   * One line for the composer menu, under 90 chars. Separate from `outputs`,
   * which is the contract's full description of what the skill returns and runs
   * several times this long; one field cannot do both jobs well.
   */
  goal: string;
  /**
   * The workspace this skill belongs to. Drives the composer menu's grouping,
   * ordering, and accent colour, and it is REQUIRED so that every skill added
   * from here on carries its workspace by construction rather than by somebody
   * remembering to update a map. See `workspace.ts`.
   */
  workspace: SkillWorkspace;
  /**
   * The `/token` that routes deterministically to this skill, kebab-case, or
   * `null` for a skill that is not user-invocable from the composer (`assist`,
   * the universal fallback; `grant_search`, which survives only as an in-turn
   * tool for the aware loop). A non-null value is advertised in the menu AND
   * honoured by `registry.route()`, so the two can never disagree: if it is
   * listed it fires, and if it is not listed there is no token to type.
   */
  slash: string | null;
  /** Human-readable description of the input shape (the actual TS type lives on `run`). */
  inputs: string;
  /** Tables/corpora the skill touches. */
  sources: SkillSource[];
  /** Human-readable description of the output. */
  outputs: string;
  /**
   * Which output sections are FACTUAL (assert something about the nonprofit) and
   * therefore require a citation. The validator reads this. Empty => the skill
   * makes no factual claims and the evidence gate is a no-op for it.
   */
  factualClaims: string[];
  /** Allowed citation kinds for this skill's factual claims (validator allow-list). */
  allowedCitationKinds: PhilV3Citation['kind'][];
  approvalClass: SkillApprovalClass;
  /** One line per side effect (e.g. "UPDATE nonprofit_grant_applications.question_answers"). */
  sideEffects: string[];
  /** Human-readable abstain conditions (the runtime check lives in `run`). */
  abstainWhen: string[];
}

/** Normalized inbound message the loop hands a skill (channel-agnostic). */
export interface SkillMessage {
  userId: string;
  nonprofitId: string;
  channel: string;
  sessionToken: string;
  text: string;
  receivedAt: string;
  /**
   * Prior conversation turns, oldest first (bounded at ingress). Routing
   * predicates may read the last assistant turn to resolve anaphora ("draft
   * one"), and the aware path threads them to the provider as real prior turns.
   * Optional and additive: absent behaves exactly like the single-turn posture.
   */
  history?: AwareHistoryTurn[];
}

/** Minimal session view a skill needs. Full session manager is a later slice. */
export interface SkillSession {
  id: string;
  nonprofitId: string;
  channel: string;
}

/** Context passed through the loop to the skill (turn-scoped). */
export interface SkillContext {
  runId: string | null;
  /** Per-call provider override for evals/debugging (Phil spec section 9). */
  providerHint?: ProviderId;
  /** Free-form turn context the ingress layer resolved (quota already applied upstream). */
  extra?: Record<string, unknown>;
}

/** What a skill's `run()` produces: the draft, pre-validation, pre-commit. */
export interface SkillDraft {
  /** User-visible text. */
  text: string;
  reasoningSummary?: string | null;
  /** Citations the skill attached to its factual claims. */
  citations: PhilV3Citation[];
  /**
   * Which declared `factualClaims` this turn actually asserted. The validator
   * checks each of these has >= 1 allowed-kind citation. Subset of the
   * contract's `factualClaims`.
   */
  assertedClaims: string[];
  /**
   * Monetary value-fidelity claims (PHIL_FINANCIAL_ACCURACY_SPEC, axis 2). For each
   * dollar figure the skill EMITS as a factual claim, it declares the stated value,
   * the citation `ref` that backs it (an id matching one of `citations`, e.g. an
   * `outcomeId` / `programId` / ledger `rowId`), and an optional per-claim tolerance
   * (default `MONETARY_TOLERANCE` = 2% relative, with a $1 absolute floor). The
   * validate phase resolves the cited evidence row's authoritative value and
   * compares: a read-only skill FLAGS an out-of-tolerance divergence (response must
   * surface it); a governed write BLOCKS unless the skill reconciled to the evidence
   * value. The citation type is row-addressable only (no value field), so the skill
   * MUST declare this map for any money fact it states; an omitted map escapes the
   * value check (presence-only). Keyed by claim key (shared with `assertedClaims`).
   */
  monetaryClaims?: Record<string, { statedValue: number; citationRef: string; tolerance?: number }>;
  /** LAM actions the skill wants to emit (the single action contract). */
  taskActions?: TaskActionV1[];
  /** Bounded draft mirror for the envelope. */
  draftAction?: Record<string, unknown> | null;
  /**
   * Native Phil artifact cards the skill wants to emit (validated + bounded by the
   * card-builder before they reach the draft). Optional and defaults to `[]` in
   * the loop, so a non-card skill is unchanged and every non-card turn emits
   * `artifacts.cards: []`. A card is a PROPOSAL; emitting it writes nothing.
   */
  cards?: PhilV3Card[];
  /**
   * Ordered typed blocks the skill wants to emit (bounded + validated by
   * blocks.io before the envelope). When present and non-empty the client
   * renders this ordered list instead of (or in addition to) prose and
   * suppresses standalone cards. Additive to the existing text + cards path.
   */
  blocks?: PhilV3Block[];
  /**
   * Model-facing text for when this skill runs as an in-turn specialist tool
   * (agent/specialistTools.ts). The model writes the reply from it, so it may
   * carry facts the user-visible `text` leaves to the cards (per-item facts,
   * source pages). Optional: absent means the tool feeds `text`, as before.
   * Never shown to the user directly.
   */
  toolText?: string;
  /**
   * Structured clarifying questions ("ask instead of answer"), already bounded
   * by the aware loop's producer caps. The core folds them onto
   * `artifacts.questions`; the text is the lead-in the user reads above the
   * option chips. Absent on every answering turn.
   */
  clarifyQuestions?: PhilV3ClarifyQuestion[];
  /**
   * Grounded follow-up prompts (max 3) for a completed turn. The core folds
   * them onto `artifacts.followUps` and omits the field when empty.
   */
  followUps?: readonly string[];
  /**
   * Hybrid workspace action triggers (max 3) for a completed turn. The core
   * folds them onto `artifacts.workspaceActions` and omits the field when empty.
   */
  workspaceActions?: readonly PhilV3WorkspaceAction[];
  /** Ordered multi-beat delivery from the `send_to_user` gate; the core folds it onto `message.sendToUser`. */
  sendToUser?: PhilV3SendToUserMeta;
  /**
   * Set when the skill chooses to abstain; loop emits an `abstained` envelope.
   *
   * `recoverable` marks an abstain whose cause is data / context that the general
   * `assist` aware loop might still ground (e.g. a specialist routed in but found
   * no application in context). When `recoverable` is true AND the routed skill is
   * not `assist`, the loop hands the turn back to `assist` once before emitting a
   * terminal abstain. Absent / false (the default) keeps today's behavior: the
   * abstain is a hard stop and the loop emits it terminally. `assist` never sets
   * this (it is the universal fallback; there is nothing to hand back to).
   */
  abstained?: { reason: string; recoverable?: boolean } | null;
  /**
   * Set ONLY when the abstain was caused by a provider failure, never by the
   * record. Server-side telemetry: it reaches the audit event and the per-call
   * row, and is never placed on the envelope a client reads. `code` is the
   * provider layer's own short code (a constant or `http_<status>`), not a
   * message. Added 2026-11-13, when a blocked gateway abstained every turn for
   * hours and each one was recorded as an honest "no data" decline.
   */
  providerError?: { code: string; kind: 'transient' | 'fatal' } | null;
  /**
   * OPTIONAL provider token usage the skill's model call(s) consumed this turn
   * (the aware loop's per-round accumulation). The core threads it onto
   * `meta.tokens` and the audit event so the turn's cost is recorded.
   * Absent / null when the skill did not capture usage; never a guess.
   */
  tokens?: AwareTokenUsage | null;
  /**
   * OPTIONAL concrete model id that answered this turn (echoed from the provider
   * response), threaded to the audit event's `model`. Absent / null when unknown.
   */
  modelId?: string | null;
  /**
   * OPTIONAL tool names OFFERED to the model this turn (aware path only; the
   * loop reports them). Threaded to the audit event's `toolsOffered` so tool
   * CHOICE (offered vs called) is measurable. Absent on non-aware skills.
   */
  toolsOffered?: string[];
  /**
   * OPTIONAL receipt of the records each read fed the model this turn (aware
   * path only; the loop reports it from tool PAYLOADS, never from the citation
   * set). The core threads it onto `meta.recordsConsulted`. Absent on non-aware
   * skills. See agent/recordsConsulted.ts.
   */
  recordsConsulted?: RecordConsulted[];
  /**
   * The named sub-agent that handled this turn (agents/, 2026-09-22), folded by
   * the assist skill from its per-turn collector. The core threads it onto
   * `meta.subAgent`. Absent when the turn delegated nothing.
   */
  subAgent?: PhilV3SubAgent | null;
  /**
   * OPTIONAL count of durable memories the pre-loop recall surfaced into the
   * turn (aware path only; the loop reports it). Threaded to the audit event's
   * `memoriesRecalled` so recall-hit rate in the wild is measurable. Absent on
   * non-aware skills; `0` is a real miss and `null` is failed/unavailable.
   */
  memoriesRecalled?: number | null;
  /** Outcome required to separate healthy misses from recall failures. */
  memoryRecallStatus?: MemoryRecallStatus;
  /**
   * OPTIONAL: the organization's logical clock the aware turn started reading at
   * (the org clock, docs/engineering/ADR_ORG_CLOCK.md). The core stamps it onto
   * `meta.orgClock`, and the turn sink onto `phil_turns.observed_clock`. Absent on
   * non-aware skills; `null` when the clock read failed.
   */
  observedClock?: number | null;
  /**
   * OPTIONAL: what cite-or-strip did to this turn's answer. The core stamps it
   * onto `meta.verify`, and the turn sink onto `phil_turns.verify_stats`. Absent
   * on skills that do not run the verifier; `null` when the turn ended before
   * any answer existed (a provider failure). Never carries answer text.
   */
  verify?: PhilV3VerifyStats | null;
}

/** The committed result of a `draft`/`commits_on_approve` skill. */
export interface SkillCommit {
  text: string;
  citations: PhilV3Citation[];
  taskActions: TaskActionV1[];
  draftAction: Record<string, unknown> | null;
  /**
   * Validated, bounded artifact cards carried to `artifacts.cards`. Optional and
   * defaulted to `[]` by the loop, so an existing `commit()` need not set it and a
   * non-card turn emits `artifacts.cards: []`.
   */
  cards?: PhilV3Card[];
  /**
   * Validated, bounded ordered blocks carried to `message.blocks`.
   * Optional; defaulted to absent by the loop.
   */
  blocks?: PhilV3Block[];
}

/** Arguments to a skill's `run()`. */
export interface SkillRunArgs {
  /** Original specialist evidence gap when this is a bounded assist handback. */
  recovery?: RecoveryContext;
  message: SkillMessage;
  session: SkillSession;
  provider: Provider;
  ctx: SkillContext;
  /** Optional live tool-progress sink, forwarded to the aware loop's `onToolEvent`. */
  onToolEvent?: (event: AwareToolEvent) => void;
  /**
   * Optional per-delta text sink, forwarded to the aware loop's `onTextDelta` so the
   * skill's prose streams live as the model generates. Omitted keeps the run
   * byte-identical (the loop takes the non-streaming path and never fires it).
   */
  onTextDelta?: (delta: string) => void;
  /**
   * Optional progressive block event sink. When present, the skill (or the
   * aware loop it calls) can emit `block_start` / `block_delta` / `block_end`
   * events for ordered rich content. The stream relay maps these to NDJSON
   * frames; the final envelope's `message.blocks` remains authoritative.
   * Omitted keeps the run byte-identical.
   */
  onBlockEvent?: StreamedBlockSink;
  /** Optional live beat sink forwarded to the aware loop's `onBeat`. */
  onBeat?: (beat: PhilDeliveryBeat) => void;
  /**
   * Optional PROVISIONAL text lane (`../provisionalText.ts`): unverified prose a
   * skill may show while the model writes, which the terminal envelope replaces.
   * Present only on a streaming turn with the lane enabled; a skill that ignores it
   * publishes after review exactly as before.
   */
  onProvisionalText?: StreamedProvisionalSink;
  /**
   * Optional progress-note lane (`../progressNotes.ts`): the model's own notes
   * between tool calls, shown as status lines and never part of the answer. A
   * skill that ignores it behaves exactly as before.
   */
  onModelUpdate?: ModelUpdateSink;
}

/**
 * A named, contracted Phil capability. The contract is declarative metadata; the
 * methods are the runtime. The loop calls `run` for every skill, then `commit`
 * only when the skill is not `commits_on_approve` (those route through the
 * approval gate in a later slice, see Phil spec section 13).
 */
export interface Skill {
  readonly contract: SkillContract;
  /** Decide whether this skill handles the message. Pure, cheap, no side effects. */
  match(message: SkillMessage, session: SkillSession): boolean | Promise<boolean>;
  /** Produce a draft (prompt assembly + source fetch + model call live here, not in the loop). */
  run(args: SkillRunArgs): Promise<SkillDraft>;
  /** Apply a validated, non-gated draft. `read_only` skills return a no-op commit. */
  commit(draft: SkillDraft, session: SkillSession): Promise<SkillCommit>;
}
