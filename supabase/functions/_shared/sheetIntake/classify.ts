/**
 * Phil's spreadsheet step: from a sheet profile to a proposed kind and column
 * mapping (Edge / Deno runtime).
 *
 * Input is ONLY a profile that `parseSheetProfile` accepted: headers and
 * statistics, never rows (D10). `buildSheetModelRequest` is the single place
 * the model payload is assembled, and it reads nothing but that profile and
 * the field catalog, so the no-cell-values test can pin it directly.
 *
 * Two proposers, same output shape:
 *   - the model, given the catalog, answers in JSON;
 *   - `baselineProposal`, a deterministic match of headers and column types
 *     against the catalog's header words. It is the answer when no model is
 *     configured or the model's answer does not validate, so a proposal always
 *     exists for a person to review. It encodes nonprofit header vocabulary,
 *     not a model defect, so it carries no shim entry (model-dependence.md).
 *
 * Every proposal carries provenance (source, model, provider, profile hash,
 * time). Nothing here writes; the caller stores it as a draft work item that a
 * person reviews. No `any`. No em dashes.
 */

import type { GenerateRequest, Provider } from '../philV3/providers/types.ts';
import {
  isSheetKind,
  kindDef,
  SHEET_KIND_DEFS,
  type SheetKind,
  type SheetKindDef,
  type TargetField,
  unmetRequired,
} from './fields.ts';
import { profileHash, type ColumnStats, type SheetProfile } from './profileGuard.ts';

export interface ColumnProposal {
  index: number;
  header: string;
  target: string | null;
  confidence: number;
}

export interface SheetProposal {
  kind: SheetKind;
  kindConfidence: number;
  columns: ColumnProposal[];
  /** Required meaning no mapped column carries, e.g. "amount" or "funder_name". */
  unmetRequired: string[];
  importable: boolean;
  destination: string | null;
}

export interface ProposalProvenance {
  source: 'model' | 'baseline';
  model: string | null;
  provider: string | null;
  profileHash: string;
  proposedAt: string;
  /** Why the model's answer was not used, when it was not. */
  fallbackReason: string | null;
}

/** A column needs this match score to be proposed at all. */
const MATCH_FLOOR = 0.5;
/** A kind needs this much total evidence before it beats "other". */
const KIND_FLOOR = 1.5;

function words(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

function headerScore(column: ColumnStats, field: TargetField): number {
  const header = words(column.header);
  if (field.avoid?.some((word) => header.includes(` ${word} `))) return 0;
  let best = 0;
  for (const hint of field.hints) {
    const h = words(hint);
    if (header === h) best = Math.max(best, 1);
    else if (header.includes(h)) best = Math.max(best, 0.55 + (0.4 * h.length) / header.length);
  }
  if (best === 0) return 0;
  if (column.inferredType === 'empty') return best * 0.5;
  return field.types.includes(column.inferredType) ? best : best * 0.3;
}

function round(value: number): number {
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}

/** Greedy one-to-one assignment of columns to a kind's fields, best matches first. */
function assign(profile: SheetProfile, def: SheetKindDef): ColumnProposal[] {
  const pairs: { index: number; key: string; score: number }[] = [];
  for (const column of profile.columns) {
    for (const field of def.fields) {
      const score = headerScore(column, field);
      if (score >= MATCH_FLOOR) pairs.push({ index: column.index, key: field.key, score });
    }
  }
  pairs.sort((a, b) => b.score - a.score || a.index - b.index);
  const byColumn = new Map<number, { key: string; score: number }>();
  const used = new Set<string>();
  for (const pair of pairs) {
    if (byColumn.has(pair.index) || used.has(pair.key)) continue;
    byColumn.set(pair.index, pair);
    used.add(pair.key);
  }
  return profile.columns.map((column) => {
    const hit = byColumn.get(column.index);
    return {
      index: column.index,
      header: column.header,
      target: hit?.key ?? null,
      confidence: round(hit?.score ?? 0),
    };
  });
}

function mappedKeys(columns: readonly ColumnProposal[]): string[] {
  return columns.flatMap((c) => (c.target ? [c.target] : []));
}

function finish(kind: SheetKind, kindConfidence: number, columns: ColumnProposal[]): SheetProposal {
  const def = kindDef(kind);
  const kept = def ? columns : columns.map((c) => ({ ...c, target: null, confidence: 0 }));
  return {
    kind,
    kindConfidence: round(kindConfidence),
    columns: kept,
    unmetRequired: unmetRequired(kind, mappedKeys(kept)),
    importable: def?.importable ?? false,
    destination: def?.destination ?? null,
  };
}

/** The deterministic proposal: catalog header words and column types, no model. */
export function baselineProposal(profile: SheetProfile): SheetProposal {
  const scored = SHEET_KIND_DEFS.map((def) => {
    const columns = assign(profile, def);
    const evidence = columns.reduce((sum, c) => sum + c.confidence, 0);
    const met = unmetRequired(def.kind, mappedKeys(columns)).length === 0;
    return { def, columns, score: evidence + (met ? 1 : 0) };
  }).sort((a, b) => b.score - a.score);
  const [best, second] = scored;
  if (!best || best.score < KIND_FLOOR) {
    const columns = profile.columns.map((c) => ({
      index: c.index,
      header: c.header,
      target: null,
      confidence: 0,
    }));
    return finish('other', 0.6, columns);
  }
  const margin = best.score / (best.score + (second?.score ?? 0));
  return finish(best.def.kind, margin, best.columns);
}

const SYSTEM_PROMPT = [
  "You map a nonprofit's spreadsheet onto Mind Light's records.",
  'You see only the column headers and statistics computed from the sheet, never its rows.',
  'Choose the kind of sheet from the catalog, or "other" when none fits.',
  'Map each column to one field key of that kind, or null. Use each field key at most once.',
  'Answer with JSON only, in this shape:',
  '{"kind": string, "kindConfidence": number 0-1, "columns": [{"index": number, "target": string or null, "confidence": number 0-1}]}',
].join('\n');

function catalogForModel(): unknown {
  return SHEET_KIND_DEFS.map((def) => ({
    kind: def.kind,
    label: def.label,
    required: def.required,
    fields: def.fields.map((field) => ({ key: field.key, label: field.label, types: field.types })),
  }));
}

/** The whole model payload. Built from the validated profile and the catalog only. */
export function buildSheetModelRequest(profile: SheetProfile, model: string): GenerateRequest {
  return {
    model,
    system: `${SYSTEM_PROMPT}\n\nCatalog:\n${JSON.stringify(catalogForModel())}`,
    messages: [{ role: 'user', content: JSON.stringify({ sheet: profile }) }],
    jsonMode: true,
    // Sized to the answer's shape: one short entry per column, so a wide sheet
    // is never cut off mid-answer.
    maxTokens: 300 + 40 * profile.columns.length,
    temperature: 0,
  };
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

type Pick = { target: string | null; confidence: number };

function readPicks(items: readonly unknown[], allowed: Set<string>, width: number) {
  const picks = new Map<number, Pick>();
  const used = new Set<string>();
  for (const item of items) {
    if (item === null || typeof item !== 'object') return null;
    const { index, target, confidence } = item as Record<string, unknown>;
    const score = readNumber(confidence);
    if (typeof index !== 'number' || !Number.isInteger(index) || score === null) return null;
    if (index < 0 || index >= width) return null;
    if (target !== null && (typeof target !== 'string' || !allowed.has(target))) return null;
    if (typeof target === 'string') {
      if (used.has(target)) return null;
      used.add(target);
    }
    picks.set(index, { target, confidence: score });
  }
  return picks;
}

/** The model's answer, validated against the catalog, or null when any part is off-catalog. */
export function parseModelProposal(text: string, profile: SheetProfile): SheetProposal | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text.trim());
  } catch {
    return null;
  }
  if (raw === null || typeof raw !== 'object') return null;
  const answer = raw as { kind?: unknown; kindConfidence?: unknown; columns?: unknown };
  if (!isSheetKind(answer.kind) || !Array.isArray(answer.columns)) return null;
  const kindConfidence = readNumber(answer.kindConfidence);
  if (kindConfidence === null) return null;
  const allowed = new Set(kindDef(answer.kind)?.fields.map((field) => field.key) ?? []);
  const picks = readPicks(answer.columns, allowed, profile.columns.length);
  if (!picks) return null;
  const columns = profile.columns.map((column) => {
    const pick = picks.get(column.index);
    return {
      index: column.index,
      header: column.header,
      target: pick?.target ?? null,
      confidence: round(pick?.target ? pick.confidence : 0),
    };
  });
  return finish(answer.kind, kindConfidence, columns);
}

export interface ProposeArgs {
  profile: SheetProfile;
  /** Null when no model is configured: the baseline answers. */
  provider: Provider | null;
  model: string | null;
  now: () => Date;
}

export async function proposeSheetMapping(
  args: ProposeArgs,
): Promise<{ proposal: SheetProposal; provenance: ProposalProvenance }> {
  const base = {
    profileHash: await profileHash(args.profile),
    proposedAt: args.now().toISOString(),
    model: null,
    provider: null,
  };
  const fallback = (reason: string) => ({
    proposal: baselineProposal(args.profile),
    provenance: { ...base, source: 'baseline' as const, fallbackReason: reason },
  });
  if (!args.provider || !args.model) return fallback('no_model');
  try {
    const response = await args.provider.generate(buildSheetModelRequest(args.profile, args.model));
    if (response.errorCode) return fallback('model_error');
    const parsed = parseModelProposal(response.text, args.profile);
    if (!parsed) return fallback('invalid_answer');
    return {
      proposal: parsed,
      provenance: {
        ...base,
        source: 'model',
        model: response.modelId || args.model,
        provider: response.provider,
        fallbackReason: null,
      },
    };
  } catch {
    return fallback('model_error');
  }
}
