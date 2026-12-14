/**
 * Pure aggregation for the Phil usage detail modal.
 *
 * Maps recent `phil.v3.turn` audit rows (`philUsageApi.listRecentPhilTurns`)
 * into by-skill / by-tool breakdowns and a normalized recent-turns list.
 * Tolerant by construction: rows written before the token-usage slice carry no
 * `metadata.tokens` / `metadata.tools` / `metadata.model` keys, and this module
 * degrades each missing field to null / empty (the UI renders placeholders)
 * rather than guessing. No React, no I/O, no `any`.
 */
import type { PhilTurnAuditRow } from '@api';

/** Token usage recorded for one turn (prompt / completion / total). */
export interface PhilTurnTokens {
  prompt: number;
  completion: number;
  total: number;
}

/** One recent Phil turn, normalized for rendering. */
export interface PhilTurnUsage {
  id: string;
  /** ISO timestamp of the turn; empty string when the row lacked one. */
  occurredAt: string;
  /** Routed skill name; null on unrouted (clarify) or pre-slice rows. */
  skill: string | null;
  /** Recorded token usage; null when the row predates per-turn recording. */
  tokens: PhilTurnTokens | null;
  /** Tool names invoked in-turn, in call order; empty when none / unrecorded. */
  tools: string[];
  /** Concrete model id when recorded; null otherwise. */
  model: string | null;
}

export interface PhilSkillUsage {
  skill: string;
  turns: number;
  /** Total recorded tokens across this skill's turns (unrecorded turns add 0). */
  tokens: number;
}

export interface PhilToolUsage {
  tool: string;
  calls: number;
}

/** The full aggregation the modal renders. */
export interface PhilUsageBreakdown {
  turns: PhilTurnUsage[];
  bySkill: PhilSkillUsage[];
  byTool: PhilToolUsage[];
  /** How many of the listed turns carry recorded token detail. */
  turnsWithTokens: number;
  /** Sum of recorded tokens across the listed turns (a lower bound). */
  tokensAcrossTurns: number;
}

/** Label used to bucket turns whose audit row carries no routed skill. */
export const UNROUTED_SKILL_LABEL = 'unrouted';

function readNumber(value: unknown): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : null;
}

/** Narrow `metadata.tokens` into a usable shape, or null (never a guess). */
function readTokens(value: unknown): PhilTurnTokens | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const prompt = readNumber(raw.prompt) ?? 0;
  const completion = readNumber(raw.completion) ?? 0;
  const total = readNumber(raw.total) ?? prompt + completion;
  if (total <= 0) return null;
  return { prompt, completion, total };
}

function readTools(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0);
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/** Normalize one audit row into a renderable turn. Tolerates missing metadata. */
export function parsePhilTurnRow(row: PhilTurnAuditRow): PhilTurnUsage {
  const metadata = row.metadata ?? {};
  return {
    id: row.id,
    occurredAt: row.createdAt,
    skill: readString(metadata.skill),
    tokens: readTokens(metadata.tokens),
    tools: readTools(metadata.tools),
    model: readString(metadata.model),
  };
}

/**
 * Aggregate recent turn rows into the modal's breakdowns. By-skill entries sort
 * by recorded tokens (desc) then turn count; by-tool entries sort by call count
 * (desc) then name. Rows without metadata still count as turns (their tokens
 * and tools simply contribute nothing).
 */
export function aggregatePhilUsage(rows: PhilTurnAuditRow[]): PhilUsageBreakdown {
  const turns = rows.map(parsePhilTurnRow);

  const skillMap = new Map<string, { turns: number; tokens: number }>();
  const toolMap = new Map<string, number>();
  let turnsWithTokens = 0;
  let tokensAcrossTurns = 0;

  for (const turn of turns) {
    const skillKey = turn.skill ?? UNROUTED_SKILL_LABEL;
    const skillEntry = skillMap.get(skillKey) ?? { turns: 0, tokens: 0 };
    skillEntry.turns += 1;
    if (turn.tokens) {
      skillEntry.tokens += turn.tokens.total;
      turnsWithTokens += 1;
      tokensAcrossTurns += turn.tokens.total;
    }
    skillMap.set(skillKey, skillEntry);

    for (const tool of turn.tools) {
      toolMap.set(tool, (toolMap.get(tool) ?? 0) + 1);
    }
  }

  const bySkill: PhilSkillUsage[] = [...skillMap.entries()]
    .map(([skill, entry]) => ({ skill, turns: entry.turns, tokens: entry.tokens }))
    .sort((a, b) => b.tokens - a.tokens || b.turns - a.turns || a.skill.localeCompare(b.skill));

  const byTool: PhilToolUsage[] = [...toolMap.entries()]
    .map(([tool, calls]) => ({ tool, calls }))
    .sort((a, b) => b.calls - a.calls || a.tool.localeCompare(b.tool));

  return { turns, bySkill, byTool, turnsWithTokens, tokensAcrossTurns };
}
