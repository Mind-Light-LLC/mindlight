/**
 * Phil program_health skill (Edge / Deno runtime).
 *
 * A `read_only`, deterministic skill that answers "how is the program doing"
 * with a DERIVED pulse: spine completeness over the seven checks, outcome
 * targets vs logged currents, and workspace-module freshness, all computed on
 * this ask and never stored. It makes NO model call, so no model spend occurs.
 *
 * THE NEVER-BLANK RULE (the reason this skill exists): a thin program is not an
 * abstain. It renders as a gap map, each gap carrying the question that would
 * fill it, so the diagnostic is ALWAYS produced and degrades honestly instead
 * of going silent. The only abstain is an org with zero programs (recoverable,
 * and the copy names the next step), or a failed read.
 *
 * Every pulse is grounded: the single factual claim (`program_pulse`) is cited
 * with a `program` citation to the row(s) the derivation read. Numbers in the
 * surface block are BINDINGS into block data, never literals in copy.
 *
 * All I/O is behind the injected `ProgramHealthPort`; the body is pure mapping.
 * Consumes the spine ONLY via `../mod.ts`; lifts the program spine via the
 * `_shared/programSpineV1.ts` mirror. No cross-runtime import. No `any`. No em
 * dashes.
 */

import type {
  PhilV3Citation,
  Skill,
  SkillCommit,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import { buildProgramSpineFromRow } from '../../programSpineV1.ts';
import {
  computeProgramPulse,
  isFreshTimestamp,
  matchesProgramHealthIntent,
  PROGRAM_FRESH_DAYS,
  PROGRAM_HEALTH_EMPTY_TEXT,
  PROGRAM_HEALTH_FAILED_TEXT,
  renderOrgPulseText,
  renderProgramPulseText,
  type ProgramPulse,
  type ProgramSurfaceStats,
} from './programHealth.io.ts';
import {
  ProgramHealthPortError,
  type ProgramHealthPort,
  type ProgramHealthRow,
  type ProgramSurfaceRecordStat,
} from './programHealth.port.ts';
import { buildFinanceSurfaceBlock, financeNavigateAction } from './financeWorkplace.io.ts';
import { PROGRAM_HEALTH_CONTRACT } from './contracts.generated.ts';

/** The single factual claim this skill makes: "this is the program's pulse". */
const PROGRAM_PULSE_CLAIM = 'program_pulse';

/** An abstain draft: zero citations, zero asserted claims. */
function abstainDraft(reason: string, recoverable = false): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason, recoverable },
  };
}

/** Fold raw surface-record stats into per-program freshness. */
function surfaceStatsByProgram(
  stats: readonly ProgramSurfaceRecordStat[],
  now: Date,
): Map<string, ProgramSurfaceStats> {
  const perProgram = new Map<string, { modules: Map<string, boolean>; last: string | null }>();
  for (const stat of stats) {
    const entry = perProgram.get(stat.programId) ?? { modules: new Map(), last: null };
    const fresh = isFreshTimestamp(stat.updatedAt, now, PROGRAM_FRESH_DAYS);
    entry.modules.set(stat.moduleId, Boolean(entry.modules.get(stat.moduleId)) || fresh);
    if (stat.updatedAt && (!entry.last || stat.updatedAt > entry.last)) entry.last = stat.updatedAt;
    perProgram.set(stat.programId, entry);
  }
  const out = new Map<string, ProgramSurfaceStats>();
  for (const [programId, entry] of perProgram) {
    out.set(programId, {
      moduleCount: entry.modules.size,
      freshModuleCount: [...entry.modules.values()].filter(Boolean).length,
      lastRecordAt: entry.last,
    });
  }
  return out;
}

const EMPTY_SURFACE: ProgramSurfaceStats = {
  moduleCount: 0,
  freshModuleCount: 0,
  lastRecordAt: null,
};

/** Resolve which program the message names, if any (pure substring match). */
export function resolveNamedProgram(
  text: string,
  rows: readonly ProgramHealthRow[],
): ProgramHealthRow | null {
  const lower = text.toLowerCase();
  let best: ProgramHealthRow | null = null;
  for (const row of rows) {
    const name = row.name.toLowerCase();
    if (name.length >= 4 && lower.includes(name)) {
      if (!best || name.length > best.name.length) best = row;
    }
  }
  return best;
}

/** The pulse surface block for one program: bindings, never literals. */
function pulseBlock(pulse: ProgramPulse, citations: PhilV3Citation[]) {
  const tracked = pulse.outcomes
    .filter((o) => o.targetNum !== null && o.currentNum !== null)
    .slice(0, 3);
  const bars = tracked.map((o, i) => ({
    id: `bar_${i}`,
    label: o.metric.slice(0, 40),
    valueBinding: `bars.v${i}`,
    targetBinding: `bars.t${i}`,
  }));
  const barData: Record<string, number> = {};
  tracked.forEach((o, i) => {
    barData[`v${i}`] = o.currentNum ?? 0;
    barData[`t${i}`] = o.targetNum ?? 1;
  });

  return buildFinanceSurfaceBlock({
    title: `${pulse.name} pulse`,
    prose: renderProgramPulseText(pulse),
    metrics: [
      { id: 'm_spec', label: 'Spec complete', binding: 'stats.spec', unit: '%', icon: 'check' },
      {
        id: 'm_targets',
        label: 'Outcome targets',
        binding: 'stats.targets',
        unit: '',
        icon: 'chart',
      },
      {
        id: 'm_fresh',
        label: `Modules fresh (${PROGRAM_FRESH_DAYS}d)`,
        binding: 'stats.fresh',
        unit: '',
        icon: 'box',
      },
    ],
    bars,
    data: {
      stats: {
        spec: pulse.spinePercent,
        targets: pulse.outcomes.length,
        fresh: pulse.surface.freshModuleCount,
      },
      bars: barData,
    },
    citations,
  });
}

/**
 * The program_health read-only skill, parameterized by an injected port. The
 * port owns the reads; the body is pure derivation and never reaches the
 * provider.
 */
export function createProgramHealthSkill(port: ProgramHealthPort): Skill {
  return {
    contract: PROGRAM_HEALTH_CONTRACT,

    // Pure predicate: a program-health / pulse / status question. Finance,
    // grant, donor, campaign, and create-a-program phrasings stand down to
    // their own skills. No I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesProgramHealthIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;

      let rows: ProgramHealthRow[];
      try {
        rows = await port.loadPrograms(nonprofitId);
      } catch (err) {
        if (err instanceof ProgramHealthPortError) return abstainDraft(PROGRAM_HEALTH_FAILED_TEXT);
        throw err;
      }

      // Zero programs: the one honest abstain, recoverable, next step named.
      if (rows.length === 0) return abstainDraft(PROGRAM_HEALTH_EMPTY_TEXT, true);

      let stats: ProgramSurfaceRecordStat[];
      try {
        stats = await port.loadSurfaceRecordStats(
          nonprofitId,
          rows.map((r) => r.id),
        );
      } catch (err) {
        // Freshness is the garnish, not the pulse: a failed stats read costs
        // the module numbers, never the diagnostic.
        if (err instanceof ProgramHealthPortError) stats = [];
        else throw err;
      }

      const now = new Date();
      const perProgram = surfaceStatsByProgram(stats, now);
      const pulses = rows.map((row) =>
        computeProgramPulse(
          buildProgramSpineFromRow(row.record),
          row.status,
          perProgram.get(row.id) ?? EMPTY_SURFACE,
        ),
      );

      const named = resolveNamedProgram(args.message.text, rows);
      const target = named
        ? (pulses.find((p) => p.programId === named.id) ?? null)
        : rows.length === 1
          ? pulses[0]
          : null;

      if (target) {
        const citations: PhilV3Citation[] = [{ kind: 'program', programId: target.programId }];
        return {
          text: renderProgramPulseText(target),
          reasoningSummary: null,
          citations,
          assertedClaims: [PROGRAM_PULSE_CLAIM],
          taskActions: [financeNavigateAction('programs', 'Open Programs')],
          draftAction: {
            kind: 'program_health',
            programId: target.programId,
            spinePercent: target.spinePercent,
            gaps: target.gaps,
            freshModuleCount: target.surface.freshModuleCount,
            moduleCount: target.surface.moduleCount,
          },
          blocks: [pulseBlock(target, citations)],
          abstained: null,
        };
      }

      // Org overview: every program cited, worst-first listing, first gap named.
      const citations: PhilV3Citation[] = pulses
        .slice(0, 12)
        .map((p) => ({ kind: 'program', programId: p.programId }));
      return {
        text: renderOrgPulseText(pulses),
        reasoningSummary: null,
        citations,
        assertedClaims: [PROGRAM_PULSE_CLAIM],
        taskActions: [financeNavigateAction('programs', 'Open Programs')],
        draftAction: {
          kind: 'program_health',
          programId: null,
          programs: pulses.map((p) => ({
            programId: p.programId,
            spinePercent: p.spinePercent,
            gapCount: p.gaps.length,
          })),
        },
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the draft through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks ?? [],
      });
    },
  };
}
