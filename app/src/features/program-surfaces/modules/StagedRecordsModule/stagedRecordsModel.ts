import type { ProgramSurfaceModuleV1 } from '@/lib/programSurfaceV1';

/**
 * The data shape behind a staged-records tool: rows that move through named
 * stages, with a date stamped at every move. Case management, a gala run-up
 * and a board packet are the same shape of work, so the stages are config
 * (`module.config.stages`) and one renderer draws them all. Rows live in
 * `program_surface_records`; this file owns the shape of `data`.
 *
 * Pure: no I/O, no React, no clock of its own. Callers pass `now`.
 */

export const STAGED_RECORDS_MAX_STAGES = 12;
export const STAGED_RECORDS_MAX_LOG = 50;

export type StagedRecordsStage = {
  id: string;
  label: string;
  /** A terminal stage is where a row usually ends: Closed, Done, Sent. */
  terminal?: boolean;
};

export type StagedRecordsConfig = {
  stages: StagedRecordsStage[];
  /** What one row is called: "Case", "Item", "Task". Drives labels only. */
  rowNoun: string;
  /** What the owner column is called: "Advocate", "Owner", "Lead". */
  ownerLabel: string;
};

export type StageMove = {
  stage: string;
  /** ISO 8601, the caller's clock at the moment of the move. */
  at: string;
  /** auth.uid() of the person who moved it, or null when unknown. */
  by: string | null;
};

export type StagedRecordData = {
  title: string;
  owner: string;
  stage: string;
  stage_log: StageMove[];
};

export const DEFAULT_STAGED_RECORDS_CONFIG: StagedRecordsConfig = {
  stages: [
    { id: 'open', label: 'Open' },
    { id: 'in_progress', label: 'In progress' },
    { id: 'done', label: 'Done', terminal: true },
  ],
  rowNoun: 'Item',
  ownerLabel: 'Owner',
};

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readString(raw: Record<string, unknown>, key: string): string {
  return typeof raw[key] === 'string' ? (raw[key] as string).trim() : '';
}

function parseStage(raw: unknown): StagedRecordsStage | null {
  if (!isPlainObject(raw)) return null;
  const id = readString(raw, 'id').toLowerCase();
  const label = readString(raw, 'label');
  if (!ID_RE.test(id) || !label) return null;
  return raw.terminal === true ? { id, label, terminal: true } : { id, label };
}

/**
 * The stages and labels a module carries. Falls back to the default set when
 * none parse, so a typo in one stage still draws a board. Duplicate ids keep
 * the first occurrence.
 */
export function resolveStagedRecordsConfig(module: ProgramSurfaceModuleV1): StagedRecordsConfig {
  const config = module.config as Record<string, unknown>;
  const seen = new Set<string>();
  const stages: StagedRecordsStage[] = [];
  const raw = Array.isArray(config.stages) ? config.stages : [];
  for (const entry of raw) {
    const stage = parseStage(entry);
    if (!stage || seen.has(stage.id)) continue;
    seen.add(stage.id);
    stages.push(stage);
    if (stages.length >= STAGED_RECORDS_MAX_STAGES) break;
  }
  return {
    stages: stages.length > 0 ? stages : DEFAULT_STAGED_RECORDS_CONFIG.stages,
    rowNoun: readString(config, 'rowNoun') || DEFAULT_STAGED_RECORDS_CONFIG.rowNoun,
    ownerLabel: readString(config, 'ownerLabel') || DEFAULT_STAGED_RECORDS_CONFIG.ownerLabel,
  };
}

function parseMove(raw: unknown): StageMove | null {
  if (!isPlainObject(raw)) return null;
  const stage = readString(raw, 'stage');
  const at = readString(raw, 'at');
  if (!stage || !at || Number.isNaN(Date.parse(at))) return null;
  const by = typeof raw.by === 'string' && raw.by.trim() ? raw.by.trim() : null;
  return { stage, at, by };
}

/**
 * Read one row's payload. An unknown stage lands in the first stage rather
 * than vanishing, so a renamed stage never hides work.
 */
export function parseStagedRecordData(
  data: Record<string, unknown>,
  config: StagedRecordsConfig,
): StagedRecordData {
  const known = new Set(config.stages.map((s) => s.id));
  const stageRaw = readString(data, 'stage');
  const first = config.stages[0]?.id ?? 'open';
  const log = (Array.isArray(data.stage_log) ? data.stage_log : [])
    .map(parseMove)
    .filter((m): m is StageMove => m !== null)
    .slice(-STAGED_RECORDS_MAX_LOG);
  return {
    title: readString(data, 'title'),
    owner: readString(data, 'owner'),
    stage: known.has(stageRaw) ? stageRaw : first,
    stage_log: log,
  };
}

/** The payload for a brand-new row: first stage, one log entry, nothing else. */
export function newStagedRecordData(
  input: { title: string; owner: string },
  config: StagedRecordsConfig,
  by: string | null,
  now: Date,
): StagedRecordData {
  const stage = config.stages[0]?.id ?? 'open';
  return {
    title: input.title.trim(),
    owner: input.owner.trim(),
    stage,
    stage_log: [{ stage, at: now.toISOString(), by }],
  };
}

/**
 * Move a row to another stage. Returns null for an unknown stage or a no-op so
 * the caller writes nothing. Every real move appends to the capped log.
 */
export function moveStagedRecord(
  data: StagedRecordData,
  toStage: string,
  config: StagedRecordsConfig,
  by: string | null,
  now: Date,
): StagedRecordData | null {
  if (!config.stages.some((s) => s.id === toStage)) return null;
  if (data.stage === toStage) return null;
  const log = [...data.stage_log, { stage: toStage, at: now.toISOString(), by }].slice(
    -STAGED_RECORDS_MAX_LOG,
  );
  return { ...data, stage: toStage, stage_log: log };
}

/** When the row entered its current stage, from the log; null when unlogged. */
export function enteredCurrentStageAt(data: StagedRecordData): string | null {
  for (let i = data.stage_log.length - 1; i >= 0; i -= 1) {
    const move = data.stage_log[i];
    if (move && move.stage === data.stage) return move.at;
  }
  return null;
}

/** Whole days in the current stage, or null when the log cannot say. */
export function daysInCurrentStage(data: StagedRecordData, now: Date): number | null {
  const at = enteredCurrentStageAt(data);
  if (!at) return null;
  const ms = now.getTime() - Date.parse(at);
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return Math.floor(ms / 86_400_000);
}

/** Plain-language age for a card: "today", "1 day", "12 days". */
export function describeAge(days: number | null): string {
  if (days === null) return '';
  if (days === 0) return 'today';
  return `${days} day${days === 1 ? '' : 's'}`;
}

/** Group parsed rows by stage, in config order, empty stages included. */
export function groupByStage<T extends { data: StagedRecordData }>(
  rows: T[],
  config: StagedRecordsConfig,
): Array<{ stage: StagedRecordsStage; rows: T[] }> {
  return config.stages.map((stage) => ({
    stage,
    rows: rows.filter((row) => row.data.stage === stage.id),
  }));
}
