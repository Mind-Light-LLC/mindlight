/**
 * programIntakeSurface: compose the starting tools for a staged program_intake
 * create, so approving the card births a WORKING workspace instead of an empty
 * one the org must configure after arriving.
 *
 * Composition is the SAME deterministic `proposeProgramSurface` contract the
 * workspace's describe-to-propose flow runs (its docblock promises an LLM/Phil
 * caller can adopt the identical shape; this is that caller's client half), fed
 * only fields the staged payload actually carries. Same inputs produce the same
 * tool list, which is what lets the card DISPLAY exactly what approval WRITES:
 * both sides call this module.
 *
 * The composed surface is re-validated through `parseProgramSurfaceV1` before it
 * ever reaches a payload, the one choke point every stored surface goes through,
 * so an unknown module type or injected key is dropped here rather than
 * persisted. Nothing in this module writes; the governed `program-create`
 * assistant action does, after a human click. No `any`. No em dashes.
 */

import { proposeProgramSurface } from '@/lib/programSurfaceProposer';
import { parseProgramSurfaceV1, type ProgramSurfaceV1 } from '@/lib/programSurfaceV1';

export type ProgramIntakeToolsProposal = {
  /** Module titles in proposal order, for the card's Suggested tools list. */
  titles: string[];
  /** One line per proposed tool, the proposer's own rationale strings. */
  rationale: string[];
  /** The validated surface approval persists under workspace_config. */
  surface: ProgramSurfaceV1;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Propose the starting tools for a staged create payload (the row-shaped
 * `toCreateData` output the edge skill stages). Returns null only when the
 * proposal fails its own parse, which means nothing safe to persist exists;
 * a payload with no matching keywords still proposes the quick-links starter.
 */
export function proposeProgramIntakeTools(
  payload: Record<string, unknown>,
): ProgramIntakeToolsProposal | null {
  const proposal = proposeProgramSurface({
    description: text(payload.description),
    programName: text(payload.name) || undefined,
    category: text(payload.category) || undefined,
    // The user's own sentence, staged by the edge skill when present. Richest
    // signal the keyword rules can read; absent on drafts staged before it.
    contextText: text(payload.sourceText) || undefined,
    makeId: () => crypto.randomUUID(),
  });

  const parsed = parseProgramSurfaceV1(proposal.surface);
  if (!parsed.ok || !parsed.surface || parsed.surface.modules.length === 0) return null;

  return {
    titles: parsed.surface.modules.map((m) => m.title),
    rationale: proposal.rationale,
    surface: parsed.surface,
  };
}

/**
 * The approval-time merge: the staged create payload with the proposed surface
 * attached under `workspace_config.program_surface_v1`. Existing
 * workspace_config keys (creation_context, icon, categories) are preserved.
 * When no valid surface can be composed the payload is returned unchanged, so
 * approval still creates the program.
 */
export function withProposedIntakeSurface(
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const proposed = proposeProgramIntakeTools(payload);
  if (!proposed) return payload;
  const existing = asRecord(payload.workspace_config) ?? {};
  return {
    ...payload,
    workspace_config: { ...existing, program_surface_v1: proposed.surface },
  };
}
