import type { PhilEnvelope } from './envelope.ts';
import type { SkillRegistry } from './skills/registry.ts';
import type { Skill, SkillContext, SkillMessage, SkillSession, SkillTier } from './skills/types.ts';
import type { Provider, ProviderId } from './providers/types.ts';
import type { ResolveCitation, ResolveCitationValue } from './validator.ts';
import type { ArtifactEvalEvent } from './quality/artifactGateStep.ts';
import type { AwareToolEvent, MemoryRecallStatus } from './agent/types.ts';
import type { StreamedBlockSink } from './ndjsonFrames.io.ts';
import type { PhilDeliveryBeat } from '../phil/deliveryBeats.ts';

/**
 * Picks a concrete provider instance for a skill's declared tier, with an
 * optional per-call hint. The tier-to-model resolution lives behind the factory
 * and the routing slice; the loop never names a model.
 */
export type ProviderFactory = (tier: SkillTier, hint?: ProviderId) => Provider;

/**
 * Audit sink. Every terminal turn is written here (Phil spec section 6 step
 * 8). The real impl writes `audit_logs` / `phil_audit_logs`; this slice takes it
 * as a dependency so the loop never touches the DB. Must not throw.
 */
export interface AuditSink {
  write(event: PhilAuditEvent): Promise<void> | void;
}

export interface PhilAuditEvent {
  runId: string | null;
  sessionId: string;
  channel: string;
  skill: string | null;
  status: PhilEnvelope['status'];
  /** Populated for `blocked`/`abstained`: the reason. */
  reason: string | null;
  /**
   * OPTIONAL dashboard window the turn was sent from (ingress-sanitized
   * workspace mode key, e.g. 'grants'), so deictic demand is measurable per
   * window. Additive: an older sink ignores the extra key. Null when the turn
   * carried no page context.
   */
  pageContext?: string | null;
  approvalClass: Skill['contract']['approvalClass'] | null;
  /**
   * Wall-clock ms from turn start to this terminal event. Added 2026-09-05:
   * the audit sink recorded `phil_llm_calls.duration_ms` as a literal 0 on
   * every row because the event never carried timing, even though the
   * envelope beside it has always computed `latencyMs` from `startedAt`.
   * Null on legacy emitters that do not measure.
   */
  durationMs?: number | null;
  /**
   * OPTIONAL provider token usage for the turn (prompt / completion / total,
   * plus the optional cache split for cost pricing: reads bill ~0.1x, writes
   * ~1.25x), when captured. Additive: an older sink ignores the extra keys.
   */
  tokens?: {
    prompt: number;
    completion: number;
    total: number;
    cacheRead?: number;
    cacheWrite?: number;
  } | null;
  /** OPTIONAL concrete model id that answered, when known. Additive. */
  model?: string | null;
  /**
   * OPTIONAL tool names invoked in-turn, in call order (one entry per tool
   * `start` event the loop emitted). Additive; empty/absent when none ran.
   */
  tools?: string[];
  /**
   * OPTIONAL names of context the LOOP attached without the model asking, in
   * attach order (currently just the grant-writing playbook read). These ride
   * the same `onToolEvent` seam as real tool calls so the step stream can render
   * them, but nothing sampled them, so they are recorded APART from `tools`.
   * Folding them in made the audit trail claim a grant tool ran on 95% of turns.
   * Additive; absent on legacy rows, empty when the loop attached nothing.
   */
  contextAttached?: string[];
  /**
   * OPTIONAL tool names OFFERED to the model this turn (aware path; read +
   * action + clarify, in offer order). With `tools` (the CALLED set) this makes
   * tool CHOICE measurable (slice 3 increment 2). Additive; absent on legacy
   * rows and non-aware skills.
   */
  toolsOffered?: string[];
  /**
   * OPTIONAL count of durable memories the pre-loop recall surfaced into the
   * turn (aware path). Completes the recall-funnel instrument: capture rate and
   * embed coverage are queryable, this makes recall hits in the wild queryable
   * too. Additive; absent on legacy rows and non-aware skills. `0` is a real
   * "recall ran and surfaced nothing", distinct from null (failed/unavailable)
   * and absent (not measured).
   */
  memoriesRecalled?: number | null;
  /** Outcome required to separate healthy misses from recall failures. */
  memoryRecallStatus?: MemoryRecallStatus;
  /**
   * OPTIONAL provider failure behind an `abstained` turn. Present means the
   * turn failed, it did not decline: the sink writes a failed `phil_llm_calls`
   * row so the health alert sees it. Additive; null or absent on every turn
   * that reached a model. `code` is the provider layer's short code, never a
   * message or a secret.
   */
  providerError?: { code: string; kind: 'transient' | 'fatal' } | null;
}

/**
 * The ingress-sanitized dashboard page context riding `ctx.extra`, or null.
 * Pure; used by both audit emit sites so every terminal turn records the
 * window it was sent from (deictic demand becomes measurable per window).
 */
export function pageContextOf(ctx: SkillContext): string | null {
  const v = ctx.extra?.pageContext;
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/** Everything the loop needs, injected. Keeps the loop pure plumbing. */
export interface PhilCoreDeps {
  registry: SkillRegistry;
  providerFactory: ProviderFactory;
  audit: AuditSink;
  /** Optional live citation resolution passed to the validator. */
  resolveCitation?: ResolveCitation;
  /**
   * Optional cited-evidence VALUE resolution passed to the validator (value-fidelity,
   * axis 2). Absent in the spine: the money-value rule stays presence-only. The
   * phil entrypoint / data-layer slice injects the Supabase-backed impl.
   */
  resolveCitationValue?: ResolveCitationValue;
  /** Clock seam for latency measurement (tests inject a fake). Defaults to Date.now. */
  now?: () => number;
}

/** One turn's inputs. Ingress + session manager produce `message` + `session`. */
export interface TurnInput {
  message: SkillMessage;
  session: SkillSession;
  ctx: SkillContext;
  /** Optional live tool-progress sink, forwarded to the routed skill's `run()`. */
  onToolEvent?: (event: AwareToolEvent) => void;
  /** Receives the final text in bounded chunks after safety and evidence checks. */
  onTextDelta?: (delta: string) => void;
  /** Receives reviewed prose blocks. The final envelope carries all block kinds. */
  onBlockEvent?: StreamedBlockSink;
  /** Optional live beat sink for verified `send_to_user` beats during the turn. */
  onBeat?: (beat: PhilDeliveryBeat) => void;
  /**
   * Optional sink for the high-risk artifact gate (6b): a `start` when a gated
   * artifact is about to be evaluated and an `end` carrying the receipt, pass or
   * block, so the caller can record a `grade` span and stream an honest
   * "checking the draft" state. The receipt carries a digest, counters and reason
   * codes, never the draft's text.
   */
  onArtifactEval?: (event: ArtifactEvalEvent) => void;
}

// WAVE4-COMPAT: remove in W4-C1
export type { PhilAuditEvent as PhilV3AuditEvent };
