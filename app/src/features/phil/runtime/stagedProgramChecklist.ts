/**
 * Checklist runtime for staged multi-program creation drafts (`draftAction` +
 * optional `taskActions` program-create steps) and shared inline editing helpers.
 * Pure parsing/transforms only; executes no writes. No `any`. No em dashes.
 */

import { parseStagedCommitAction } from './stagedCommitAction';

export interface StagedProgramDraftItem {
  id: string;
  name: string;
  payload: Record<string, unknown>;
  missing: string[];
  prose: string | null;
  checked: boolean;
  source: 'draft_action' | 'task_action';
}

export interface ProgramInlineEdits {
  name?: string;
  description?: string;
  category?: string;
  location?: string;
  targetBeneficiaries?: string;
}

export interface ProgramInlineEditFieldDescriptor {
  key: keyof ProgramInlineEdits;
  label: string;
  placeholder: string;
}

export const PROGRAM_INLINE_EDIT_FIELDS: readonly ProgramInlineEditFieldDescriptor[] = [
  { key: 'name', label: 'Program name', placeholder: 'Program name' },
  { key: 'description', label: 'Description', placeholder: 'One-line description' },
  { key: 'category', label: 'Category', placeholder: 'e.g. Youth Education' },
  { key: 'location', label: 'Location', placeholder: 'e.g. East Oakland' },
  {
    key: 'targetBeneficiaries',
    label: 'Target beneficiaries',
    placeholder: 'e.g. Youth ages 14-18',
  },
];

function asRecord(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

const readText = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

function extractTaskProgramName(
  entry: Record<string, unknown>,
  data: Record<string, unknown> | null,
  args: Record<string, unknown> | null,
): string | null {
  const name = readText(data?.name) || readText(args?.name);
  if (name) return name;
  const label = readText(entry.label);
  return label && label.toLowerCase() !== 'program-create' ? label : null;
}

interface DraftCandidate {
  name: string;
  payload: Record<string, unknown>;
  missing: string[];
  prose: string | null;
}

/**
 * Collect staged program drafts from `draftAction` (primary + `additionalDrafts`)
 * and `program-create` entries in `taskActions`, deduplicated case-insensitively.
 */
export function parseStagedProgramChecklist(
  draftAction: unknown,
  taskActions?: unknown,
): StagedProgramDraftItem[] {
  const items: StagedProgramDraftItem[] = [];
  const seen = new Set<string>();
  const add = (id: string, d: DraftCandidate, source: 'draft_action' | 'task_action') => {
    const key = d.name.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    items.push({ id, ...d, name: d.name.trim(), checked: true, source });
  };

  const parsedDraft = parseStagedCommitAction(draftAction);
  if (parsedDraft?.kind === 'program_intake') {
    add('draft-0', parsedDraft, 'draft_action');
    parsedDraft.additionalDrafts?.forEach((d, i) => add(`draft-${i + 1}`, d, 'draft_action'));
  }

  if (Array.isArray(taskActions)) {
    taskActions.forEach((raw, idx) => {
      const entry = asRecord(raw);
      if (!entry || entry.target !== 'program-create') return;
      const data = asRecord(entry.data);
      const args = asRecord(entry.args);
      const name = extractTaskProgramName(entry, data, args);
      if (!name) return;
      const payload: Record<string, unknown> = { ...(args ?? {}), ...(data ?? {}), name };
      const missing = Array.isArray(entry.missing)
        ? entry.missing.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        : [];
      const prose = readText(entry.prose) || readText(entry.rationale) || null;
      add(`task-${idx}`, { name, payload, missing, prose }, 'task_action');
    });
  }
  return items;
}

/** Read the editable inline fields out of a staged program payload. */
export function readProgramInlineEdits(
  payload: Record<string, unknown>,
): Required<ProgramInlineEdits> {
  return {
    name: readText(payload.name),
    description: readText(payload.description) || readText(payload.summary),
    category: readText(payload.category),
    location: readText(payload.location),
    targetBeneficiaries:
      readText(payload.targetBeneficiaries) || readText(payload.target_beneficiaries),
  };
}

/**
 * Clone payload with trimmed inline edits; blank name preserves current name
 * while blank optional fields remove their keys.
 */
export function applyInlineProgramEdits(
  payload: Record<string, unknown>,
  edits: ProgramInlineEdits,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...payload };
  if (edits.name && edits.name.trim()) next.name = edits.name.trim();
  for (const key of ['description', 'category', 'location'] as const) {
    if (edits[key] === undefined) continue;
    const trimmed = edits[key].trim();
    if (trimmed) next[key] = trimmed;
    else delete next[key];
  }
  if (edits.targetBeneficiaries !== undefined) {
    const trimmed = edits.targetBeneficiaries.trim();
    delete next.target_beneficiaries;
    if (trimmed) next.targetBeneficiaries = trimmed;
    else delete next.targetBeneficiaries;
  }
  return next;
}

const MISSING_GROUP: Record<string, string> = {
  name: 'name',
  programname: 'name',
  category: 'category',
  description: 'description',
  onelinedescription: 'description',
  summary: 'description',
  location: 'location',
  targetbeneficiaries: 'beneficiaries',
  beneficiaries: 'beneficiaries',
  frequency: 'frequency',
  cadence: 'frequency',
  startdate: 'startDate',
  budget: 'budget',
  outcometarget: 'kpis',
  kpis: 'kpis',
};

function isFieldPopulated(payload: Record<string, unknown>, label: string): boolean {
  const norm = label
    .trim()
    .toLowerCase()
    .replace(/^an?\s+/, '')
    .replace(/[\s_-]+/g, '');
  const group = MISSING_GROUP[norm];
  if (!group) return false;
  const cfg = asRecord(payload.workspace_config);
  const kpis = asRecord(payload.kpis);
  const nonEmpty = (v: unknown) => readText(v).length > 0;
  const hasNumBudget = typeof payload.budget === 'number' && Number.isFinite(payload.budget);
  const checks: Record<string, boolean> = {
    name: nonEmpty(payload.name),
    category:
      nonEmpty(payload.category) || (Array.isArray(cfg?.categories) && cfg.categories.length > 0),
    description: nonEmpty(payload.description) || nonEmpty(payload.summary),
    location: nonEmpty(payload.location),
    beneficiaries: nonEmpty(payload.targetBeneficiaries) || nonEmpty(payload.target_beneficiaries),
    frequency: nonEmpty(payload.frequency),
    startDate: nonEmpty(payload.start_date) || nonEmpty(payload.startDate),
    budget: hasNumBudget || nonEmpty(payload.budget),
    kpis: Boolean(kpis && Array.isArray(kpis.targets) && kpis.targets.length > 0),
  };
  return Boolean(checks[group]);
}

/** Filter resolved entries out of `originalMissing`, or list open optional fields when omitted. */
export function computeOpenProgramFields(
  payload: Record<string, unknown>,
  originalMissing?: string[],
): string[] {
  const fields = originalMissing ?? ['category', 'description', 'location', 'target beneficiaries'];
  return fields.filter((field) => !isFieldPopulated(payload, field));
}
