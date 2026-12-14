/**
 * ProgramCase v1: the generated CONFIGURATION a program's case work runs on,
 * stored at nonprofit_programs.workspace_config.program_case_v1.
 *
 * What is generative and what is not. Phil may generate, per program, the
 * service catalog (what this program delivers and in what unit), the case
 * stages, the intake fields, and the person noun. Phil never asks for a table.
 * Underneath every program sits ONE fixed spine (people, program_enrollments,
 * service_events) so an organization can count the people it serves once,
 * across programs. This file is the grammar for the generated half; the spine
 * is the migration. The one thing that must be a real column is the person id.
 *
 * Canonical dual-runtime contract shared by the web client and Deno Edge
 * functions so service_events.service_id validates against the exact catalog
 * the client renders.
 *
 * Parser posture matches programSurfaceV1: never throws, drops what it cannot
 * read and says so in `issues`, caps every list and warns when it truncates.
 */

export const PROGRAM_CASE_VERSION = 1 as const;
export const PROGRAM_CASE_MAX_SERVICES = 24;
export const PROGRAM_CASE_MAX_STAGES = 12;
export const PROGRAM_CASE_MAX_FIELDS = 24;
export const PROGRAM_CASE_DEFAULT_PERSON_NOUN = 'person';

export const PROGRAM_CASE_FIELD_KINDS = ['text', 'number', 'date', 'select', 'boolean'] as const;
export type ProgramCaseFieldKind = (typeof PROGRAM_CASE_FIELD_KINDS)[number];

export type ProgramCaseServiceV1 = {
  id: string;
  label: string;
  /** 'night', 'session', 'pound', 'referral', 'usd'. Free text, denormalized onto each event. */
  unit: string;
  description?: string;
};

export type ProgramCaseStageV1 = {
  id: string;
  label: string;
  /** A terminal stage is where an enrollment usually exits. */
  terminal?: boolean;
};

export type ProgramCaseFieldV1 = {
  id: string;
  label: string;
  kind: ProgramCaseFieldKind;
  options?: string[];
  required?: boolean;
};

export type ProgramCaseV1 = {
  caseVersion: typeof PROGRAM_CASE_VERSION;
  /** 'survivor', 'participant', 'student', 'household'. Drives labels only. */
  personNoun?: string;
  services: ProgramCaseServiceV1[];
  stages: ProgramCaseStageV1[];
  intakeFields: ProgramCaseFieldV1[];
  generatedFrom?: {
    creationSessionHash?: string;
    philTurnId?: string;
  };
};

export type ParseProgramCaseResult = {
  ok: boolean;
  caseConfig: ProgramCaseV1 | null;
  issues: string[];
};

const FIELD_KIND_SET = new Set<string>(PROGRAM_CASE_FIELD_KINDS);
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readString(raw: Record<string, unknown>, key: string): string {
  return typeof raw[key] === 'string' ? (raw[key] as string).trim() : '';
}

/** Ids are slugs so they survive as service_events.service_id and jsonb keys. */
function readId(raw: Record<string, unknown>): string {
  const id = readString(raw, 'id').toLowerCase();
  return ID_RE.test(id) ? id : '';
}

function parseService(raw: unknown, index: number, issues: string[]): ProgramCaseServiceV1 | null {
  if (!isPlainObject(raw)) {
    issues.push(`Service ${index + 1} must be an object.`);
    return null;
  }
  const id = readId(raw);
  const label = readString(raw, 'label');
  const unit = readString(raw, 'unit');
  if (!id) issues.push(`Service ${index + 1} needs a slug id (letters, digits, - or _).`);
  if (!label) issues.push(`Service ${index + 1} needs a label.`);
  if (!unit) issues.push(`Service ${index + 1} (${label || id || '?'}) needs a unit.`);
  if (!id || !label || !unit) return null;
  const description = readString(raw, 'description');
  return description ? { id, label, unit, description } : { id, label, unit };
}

function parseStage(raw: unknown, index: number, issues: string[]): ProgramCaseStageV1 | null {
  if (!isPlainObject(raw)) {
    issues.push(`Stage ${index + 1} must be an object.`);
    return null;
  }
  const id = readId(raw);
  const label = readString(raw, 'label');
  if (!id) issues.push(`Stage ${index + 1} needs a slug id.`);
  if (!label) issues.push(`Stage ${index + 1} needs a label.`);
  if (!id || !label) return null;
  return raw.terminal === true ? { id, label, terminal: true } : { id, label };
}

function parseField(raw: unknown, index: number, issues: string[]): ProgramCaseFieldV1 | null {
  if (!isPlainObject(raw)) {
    issues.push(`Intake field ${index + 1} must be an object.`);
    return null;
  }
  const id = readId(raw);
  const label = readString(raw, 'label');
  const kindRaw = readString(raw, 'kind');
  if (!id) issues.push(`Intake field ${index + 1} needs a slug id.`);
  if (!label) issues.push(`Intake field ${index + 1} needs a label.`);
  if (!FIELD_KIND_SET.has(kindRaw)) {
    issues.push(
      kindRaw
        ? `Intake field ${index + 1} (${label || id}) has unsupported kind "${kindRaw}".`
        : `Intake field ${index + 1} (${label || id}) is missing a kind.`,
    );
  }
  if (!id || !label || !FIELD_KIND_SET.has(kindRaw)) return null;
  const field: ProgramCaseFieldV1 = { id, label, kind: kindRaw as ProgramCaseFieldKind };
  if (Array.isArray(raw.options)) {
    const options = raw.options
      .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
      .map((entry) => entry.trim());
    if (options.length > 0) field.options = options;
  }
  if (field.kind === 'select' && !field.options) {
    issues.push(`Intake field ${index + 1} (${label}) is a select with no options.`);
    return null;
  }
  if (raw.required === true) field.required = true;
  return field;
}

function dedupeById<T extends { id: string }>(entries: T[], noun: string, issues: string[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const entry of entries) {
    if (seen.has(entry.id)) {
      issues.push(`Duplicate ${noun} id "${entry.id}" dropped.`);
      continue;
    }
    seen.add(entry.id);
    out.push(entry);
  }
  return out;
}

function parseList<T extends { id: string }>(
  raw: unknown,
  key: string,
  cap: number,
  noun: string,
  parseOne: (entry: unknown, index: number, issues: string[]) => T | null,
  issues: string[],
): T[] {
  const list = Array.isArray(raw) ? raw : [];
  if (raw !== undefined && !Array.isArray(raw)) issues.push(`${key} must be an array.`);
  if (list.length > cap) {
    issues.push(`${key} has ${list.length} entries; only the first ${cap} are kept.`);
  }
  const parsed: T[] = [];
  for (const [index, entry] of list.slice(0, cap).entries()) {
    const one = parseOne(entry, index, issues);
    if (one) parsed.push(one);
  }
  return dedupeById(parsed, noun, issues);
}

export function parseProgramCaseV1(raw: unknown): ParseProgramCaseResult {
  const issues: string[] = [];
  if (!isPlainObject(raw)) {
    issues.push('Program case config root must be an object.');
    return { ok: false, caseConfig: null, issues };
  }
  const version = typeof raw.caseVersion === 'number' ? raw.caseVersion : Number(raw.caseVersion);
  if (version !== PROGRAM_CASE_VERSION) {
    issues.push(`caseVersion must be ${PROGRAM_CASE_VERSION}.`);
    return { ok: false, caseConfig: null, issues };
  }

  const services = parseList(
    raw.services,
    'services',
    PROGRAM_CASE_MAX_SERVICES,
    'service',
    parseService,
    issues,
  );
  const stages = parseList(
    raw.stages,
    'stages',
    PROGRAM_CASE_MAX_STAGES,
    'stage',
    parseStage,
    issues,
  );
  const intakeFields = parseList(
    raw.intakeFields,
    'intakeFields',
    PROGRAM_CASE_MAX_FIELDS,
    'intake field',
    parseField,
    issues,
  );

  const personNounRaw = readString(raw, 'personNoun');
  const personNoun = personNounRaw ? personNounRaw.slice(0, 40) : undefined;

  let generatedFrom: ProgramCaseV1['generatedFrom'];
  if (isPlainObject(raw.generatedFrom)) {
    const gf = raw.generatedFrom;
    generatedFrom = {
      creationSessionHash:
        typeof gf.creationSessionHash === 'string' ? gf.creationSessionHash : undefined,
      philTurnId: typeof gf.philTurnId === 'string' ? gf.philTurnId : undefined,
    };
  }

  return {
    ok: true,
    caseConfig: {
      caseVersion: PROGRAM_CASE_VERSION,
      personNoun,
      services,
      stages,
      intakeFields,
      generatedFrom,
    },
    issues,
  };
}

/**
 * Read the case config off a program's workspace_config. A program with no
 * program_case_v1 is a legacy program, not an error: the door then accepts any
 * service_id and stores the id as its own label.
 */
export function parseProgramCaseFromWorkspaceConfig(
  cfg: Record<string, unknown> | null | undefined,
): ParseProgramCaseResult {
  if (!cfg || !isPlainObject(cfg)) {
    return { ok: false, caseConfig: null, issues: ['workspace_config is missing.'] };
  }
  if (cfg.program_case_v1 === undefined) {
    return { ok: false, caseConfig: null, issues: ['program_case_v1 is not set.'] };
  }
  return parseProgramCaseV1(cfg.program_case_v1);
}

/** Look a service up by id. Null when the catalog does not carry it. */
export function findProgramCaseService(
  caseConfig: ProgramCaseV1 | null,
  serviceId: string,
): ProgramCaseServiceV1 | null {
  if (!caseConfig) return null;
  const id = serviceId.trim().toLowerCase();
  return caseConfig.services.find((entry) => entry.id === id) ?? null;
}

/** The label a program uses for the people it serves. */
export function programCasePersonNoun(caseConfig: ProgramCaseV1 | null): string {
  return caseConfig?.personNoun || PROGRAM_CASE_DEFAULT_PERSON_NOUN;
}
