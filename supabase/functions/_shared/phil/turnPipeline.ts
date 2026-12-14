/**
 * Canonical 5-Box Phil Turn Pipeline (Edge / Deno runtime, pure, zero I/O, zero `any`).
 * Wires Phase 1-3 primitives behind `phil.instinct_v1` (dark by default per D-2026-10-06a).
 */

import * as cadence from './cadenceMemory.ts';
import {
  buildAccessBoundaryHint,
  filterOrgContextByCheckmarks,
  REQUESTABLE_PHIL_DOMAINS,
  type FilterOrgContextInput,
} from './domainAccessFilter.ts';
import * as episodic from './episodicMemory.ts';
import { buildLocaleMatchDirective, detectUserLocale } from './localeMatch.ts';
import { evaluateTurnTelemetry, type TurnTelemetryInput } from './prodTelemetry.ts';
import { buildTeamActivityPulse } from './teamActivityPulse.ts';
import {
  buildTeammateMouthPrompt,
  detectAiCliches,
  resolveDynamicTokenBudget,
} from './teammateMouth.ts';
import { resolveTurnPosture, type TurnPostureInput } from './turnPosture.ts';
import {
  createEmptyWorkingState,
  formatWorkingStateForPrompt,
  mergeTurnWorkingState,
  type TurnWorkingState,
  type TurnWorkingStatePatch,
} from './turnWorkingState.ts';

export interface PhilTurnPipelineInput<TSms = string>
  extends
    Pick<FilterOrgContextInput, 'checkmarks'>,
    Partial<Omit<FilterOrgContextInput, 'checkmarks'>>,
    Partial<
      Pick<
        episodic.SelectRelevantEpisodesInput,
        'episodes' | 'activeEntityIds' | 'liveEntityUpdatedAt'
      >
    > {
  readonly instinctEnabled: boolean;
  readonly currentUserId: string;
  readonly userRole?: string;
  readonly channel?: episodic.EpisodeChannel;
  readonly question: string;
  readonly cleanQuestion?: string;
  readonly postureFlags?: Partial<Omit<TurnPostureInput, 'question' | 'cleanQuestion'>>;
  readonly hasAttachedCard?: boolean;
  readonly isMultiStepLookup?: boolean;
  readonly fallbackLocale?: string;
  readonly nowIso?: string;
  readonly cadenceSeed?: string;
  readonly defaultLoopCap?: number;
  readonly smsMessages?: readonly TSms[];
  readonly smsActiveWindow?: number;
  readonly workingState?: TurnWorkingState | null;
  readonly cadenceState?: cadence.CadenceMemoryState | null;
  readonly verifiedFacts?: readonly string[];
  readonly attachedCardSummary?: string | null;
  readonly requestFinalizerPrompt?: boolean;
}

export interface PhilTurnPipelinePrepared<TSms = string> {
  readonly active: true;
  readonly gate: {
    readonly context: ReturnType<typeof filterOrgContextByCheckmarks>;
    readonly teamPulse: ReturnType<typeof buildTeamActivityPulse>;
    readonly episodes: ReturnType<typeof episodic.selectRelevantEpisodes>;
    readonly episodesPrompt: string;
    readonly smsSlice: episodic.SmsThreadSlice<TSms> | null;
    readonly workingStatePrompt: string;
  };
  readonly posture: {
    readonly decision: ReturnType<typeof resolveTurnPosture>;
    readonly budget: ReturnType<typeof resolveDynamicTokenBudget>;
    readonly locale: ReturnType<typeof detectUserLocale>;
    readonly localeDirective: string;
    readonly cadenceStyle: cadence.PhilCadenceStyle;
    readonly cadenceDirective: string;
  };
  readonly boundary: {
    readonly stripAllTools: boolean;
    readonly stripActionTools: boolean;
    readonly loopCap: number;
    readonly maxTokens: number;
    readonly accessBoundaryHint: string;
  };
  readonly mouth: { readonly prompt: string | null };
}

export interface FinalizePhilTurnInput extends TurnTelemetryInput {
  readonly instinctEnabled: boolean;
  readonly cadenceState?: cadence.CadenceMemoryState | null;
  readonly usedCadenceStyle?: cadence.PhilCadenceStyle | null;
  readonly workingState?: TurnWorkingState | null;
  readonly workingStatePatch?: TurnWorkingStatePatch | null;
  readonly nowIso?: string;
}

export interface PhilTurnPipelineFinalized {
  readonly active: true;
  readonly telemetry: ReturnType<typeof evaluateTurnTelemetry>;
  readonly detectedCliches: readonly string[];
  readonly nextCadenceMemory: cadence.CadenceMemoryState;
  readonly nextWorkingState: TurnWorkingState;
}

const DEFAULT_POSTURE_FLAGS = {
  hasAttachments: false,
  fastVoiceGreeting: false,
  fastTypedSocial: false,
  fastCapabilityTurn: false,
  fastOnboarding: false,
} as const;

/** Execute Boxes 1-4 of the canonical Phil Turn Pipeline when `instinctEnabled` is true. */
export function preparePhilTurnPipeline<TSms = string>(
  input: PhilTurnPipelineInput<TSms>,
): { readonly active: false } | PhilTurnPipelinePrepared<TSms> {
  if (!input.instinctEnabled) return { active: false };
  const cleanQuestion = (input.cleanQuestion ?? input.question).trim();
  const nowIso = input.nowIso ?? new Date().toISOString();
  const { checkmarks, memories = [], connectors = [], workItems = [], currentUserId } = input;
  // Box 1: Gate & Context (fail-closed on domain scope violations).
  const context = filterOrgContextByCheckmarks({ checkmarks, memories, connectors, workItems });
  const teamPulse = buildTeamActivityPulse({
    currentUserId,
    checkmarks: context.effectiveCheckmarks,
    activeWorkItems: context.allowedWorkItems,
    sharedConnectors: context.allowedConnectors,
    nowIso,
  });
  if (context.scopeViolationCount !== 0 || teamPulse.scopeViolationCount !== 0) {
    throw new Error('Fail-closed: domain scope violation');
  }
  const episodes = episodic.selectRelevantEpisodes({
    episodes: input.episodes ?? [],
    allowedDomains: REQUESTABLE_PHIL_DOMAINS.filter((d) => context.effectiveCheckmarks[d]),
    queryText: cleanQuestion,
    activeEntityIds: input.activeEntityIds,
    liveEntityUpdatedAt: input.liveEntityUpdatedAt,
  });
  const smsSlice =
    input.channel === 'sms' && input.smsMessages
      ? episodic.sliceContinuousSmsThread(input.smsMessages, input.smsActiveWindow)
      : null;
  // Box 2: Posture & Budget (model-first under phil.instinct_v1).
  const decision = resolveTurnPosture({
    ...DEFAULT_POSTURE_FLAGS,
    ...input.postureFlags,
    question: input.question,
    cleanQuestion,
    instinctEnabled: true,
  });
  const budget = resolveDynamicTokenBudget(
    cleanQuestion,
    !!input.hasAttachedCard,
    !!input.isMultiStepLookup,
    { modelFirst: decision.posture !== 'social' },
  );
  const locale = detectUserLocale(cleanQuestion, input.fallbackLocale);
  const cadenceBase = input.cadenceState ?? cadence.emptyCadenceMemory();
  const cadenceStyle = cadence.sampleNextCadenceStyle(
    input.cadenceSeed ?? `${currentUserId}:${cleanQuestion}`,
    cadenceBase.lastCadenceStyle,
  );
  // Box 3 & Box 4: Tool/Verify boundary + Teammate Mouth finalizer prompt.
  const needsMouth =
    input.requestFinalizerPrompt !== false &&
    (input.requestFinalizerPrompt === true ||
      decision.posture === 'social' ||
      (input.verifiedFacts?.length ?? 0) > 0 ||
      Boolean(input.attachedCardSummary));
  return {
    active: true,
    gate: {
      context,
      teamPulse,
      episodes,
      episodesPrompt: episodic.formatEpisodesForPrompt(episodes),
      smsSlice,
      workingStatePrompt: formatWorkingStateForPrompt(input.workingState),
    },
    posture: {
      decision,
      budget,
      locale,
      localeDirective: buildLocaleMatchDirective(locale),
      cadenceStyle,
      cadenceDirective: cadence.buildCadenceDirective(cadenceStyle, cadenceBase.recentOpenings),
    },
    boundary: {
      stripAllTools: decision.stripAllTools,
      stripActionTools: decision.stripActionTools,
      loopCap: decision.loopCapOverride ?? input.defaultLoopCap ?? 4,
      maxTokens:
        decision.maxTokensOverride !== null
          ? Math.min(decision.maxTokensOverride, budget.maxTokens)
          : budget.maxTokens,
      accessBoundaryHint: buildAccessBoundaryHint(context.effectiveCheckmarks),
    },
    mouth: {
      prompt: needsMouth
        ? buildTeammateMouthPrompt({
            userText: cleanQuestion,
            verifiedFacts: input.verifiedFacts ?? [],
            attachedCardSummary: input.attachedCardSummary ?? null,
            userRole: input.userRole ?? 'staff_dev',
            register: budget.register,
          })
        : null,
    },
  };
}

/** Execute Box 5 (telemetry, cliche check, cadence + working state writeback). */
export function finalizePhilTurnPipeline(
  input: FinalizePhilTurnInput,
): { readonly active: false } | PhilTurnPipelineFinalized {
  if (!input.instinctEnabled) return { active: false };
  const base = evaluateTurnTelemetry(input);
  const detectedCliches = detectAiCliches(input.assistantText);
  const opened = cadence.appendRecentOpening(
    input.cadenceState ?? cadence.emptyCadenceMemory(),
    input.assistantText,
  );
  return {
    active: true,
    telemetry: { ...base, clicheHitCount: Math.max(base.clicheHitCount, detectedCliches.length) },
    detectedCliches,
    nextCadenceMemory: {
      ...opened,
      lastCadenceStyle: input.usedCadenceStyle ?? opened.lastCadenceStyle,
    },
    nextWorkingState: input.workingStatePatch
      ? mergeTurnWorkingState(input.workingState, input.workingStatePatch)
      : (input.workingState ?? createEmptyWorkingState(input.nowIso ?? new Date().toISOString())),
  };
}
