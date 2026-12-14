/**
 * Turn `trail_list_for_actor` rows into plain activity entries: what one
 * teammate did, to which record, where and when (Phil thread 5). Pure: no I/O,
 * no clock.
 *
 * What a row can say is bounded by what the function returns: the row id, the
 * time, the action, the actor kind, the entity type and id, the NAMES of the
 * fields that changed, and word counts of long text fields. It never returns a
 * value before or after, so no entry claims one. Word counts become notes such
 * as "Added 240 words."
 *
 * ALLOWLIST, never a denylist: only the audited tables and named actions below
 * become entries. Everything else is dropped without being counted, which keeps
 * out the rows that are not work on a record (sign-ins, the person's own Phil
 * conversations, consent toggles) and does not hint at how many there were.
 *
 * Record labels (a section title, an application title) are looked up by the
 * caller with the asker's own client and passed in; a row with no label reads
 * as its kind ("a grant section"). No `any`. No em dashes.
 */

/** One `trail_list_for_actor` row, parsed. */
export interface TrailActorRow {
  id: string;
  createdAt: string;
  action: string;
  status: string | null;
  actorKind: string | null;
  entityType: string | null;
  entityId: string | null;
  changedFields: string[];
  heavyFieldsChanged: string[];
  heavyFieldWords: Record<string, { before: number | null; after: number | null }>;
}

/** The record an entry touched, so the row can open it. */
export interface TeammateActivityRecord {
  entityType: string;
  entityId: string;
  /** The `audit_logs` row the entry was read from. */
  sourceRowId: string;
  label?: string;
}

/** One thing a teammate did. Registry-local; the agent maps it to the activity block. */
export interface TeammateActivityEntry {
  at: string;
  verb: string;
  object: string;
  workspace?: string;
  note?: string;
  /** True when Phil did it on the person's behalf ("Phil, for Maria"). */
  byPhil: boolean;
  record?: TeammateActivityRecord;
}

/** Labels for records, read with the asker's own client. */
export interface TeammateActivityLabels {
  /** Section id to its title and parent application. */
  sections: ReadonlyMap<string, { title: string | null; applicationId: string | null }>;
  /** Application id to its title. */
  applications: ReadonlyMap<string, string>;
}

export const NO_LABELS: TeammateActivityLabels = { sections: new Map(), applications: new Map() };

interface EntitySpec {
  noun: string;
  workspace?: string;
  /** The record kind the activity renderer can open; absent means plain text. */
  recordType?: string;
}

/** Audited tables (`metadata.entity_type`) that become entries. */
const ENTITY_SPECS: Readonly<Record<string, EntitySpec>> = {
  grant_application_sections: {
    noun: 'a grant section',
    workspace: 'grants',
    recordType: 'grant_section',
  },
  nonprofit_grant_applications: {
    noun: 'a grant application',
    workspace: 'grants',
    recordType: 'grant_application',
  },
  grant_opportunities: {
    noun: 'a grant opportunity',
    workspace: 'grants',
    recordType: 'opportunity',
  },
  nonprofit_programs: { noun: 'a program', workspace: 'programs', recordType: 'program' },
  volunteer_opportunities: { noun: 'a volunteer opportunity', workspace: 'programs' },
  donations: { noun: 'a gift', workspace: 'donors', recordType: 'donation' },
  crm_contacts: { noun: 'a contact', workspace: 'donors', recordType: 'donor' },
  donor_segments: { noun: 'a donor segment', workspace: 'donors' },
  campaigns: { noun: 'a campaign', workspace: 'campaigns' },
  nonprofit_funds: { noun: 'a fund', workspace: 'financials', recordType: 'fund' },
  budgets: { noun: 'a budget', workspace: 'financials', recordType: 'budget' },
  budget_line_items: { noun: 'a budget line', workspace: 'financials', recordType: 'budget' },
  payroll_allocations: {
    noun: 'a payroll allocation',
    workspace: 'financials',
    recordType: 'financial',
  },
  financial_transactions: {
    noun: 'a transaction',
    workspace: 'financials',
    recordType: 'transaction',
  },
  expense_requests: { noun: 'an expense request', workspace: 'financials', recordType: 'expense' },
  vendor_invoices: { noun: 'a vendor invoice', workspace: 'financials', recordType: 'financial' },
  nonprofit_events: { noun: 'an event', workspace: 'events', recordType: 'event' },
  nonprofit_invitations: { noun: 'a team invitation', workspace: 'team', recordType: 'member' },
  nonprofit_admins: { noun: 'an admin seat', workspace: 'team', recordType: 'member' },
  nonprofits: { noun: 'the organization profile' },
};

/** Actions written by app code rather than a table trigger, with their own verb. */
const NAMED_ACTIONS: Readonly<Record<string, { verb: string; noun: string; workspace?: string }>> =
  {
    program_created: { verb: 'created', noun: 'a program', workspace: 'programs' },
    campaign_created: { verb: 'created', noun: 'a campaign', workspace: 'campaigns' },
    event_created: { verb: 'created', noun: 'an event', workspace: 'events' },
    opportunity_created: { verb: 'added', noun: 'a grant opportunity', workspace: 'grants' },
    workspace_file_upload: { verb: 'uploaded', noun: 'a file' },
    'compliance.policy.attested': { verb: 'attested', noun: 'a compliance policy' },
    'phil.guardrails.updated': { verb: 'changed', noun: "Phil's guardrails" },
  };

const TRIGGER_VERBS: Readonly<Record<string, string>> = {
  insert: 'created',
  update: 'edited',
  delete: 'deleted',
};

/** Statuses that mean the act did not happen, so it is not something they did. */
const NOT_DONE = new Set(['failed', 'error', 'denied', 'rejected', 'blocked', 'pending']);

/** Field names that move on their own and say nothing about the work. */
const QUIET_FIELDS = new Set([
  'id',
  'nonprofit_id',
  'created_at',
  'updated_at',
  'metadata',
  'search_vector',
  'embedding',
  'version',
]);

/** Long text fields with a word count, and how a note names them. The draft itself needs no name. */
const HEAVY_FIELD_NAMES: Readonly<Record<string, string>> = {
  draft_content: '',
  question_text: 'question',
  source_context: 'source notes',
  cited_evidence: 'cited evidence',
};

/** Field names shown in one note. More reads as a list, not a note. */
const MAX_NAMED_FIELDS = 4;

/** Actor kinds that mean Phil did the act for the person on the row. */
export function isPhilActor(actorKind: string | null): boolean {
  if (!actorKind) return false;
  const kind = actorKind.toLowerCase();
  return (
    kind === 'phil' ||
    kind === 'agent:phil' ||
    kind === 'system:phil' ||
    kind.startsWith('system:phil:')
  );
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string' && v.length > 0)
    : [];
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : null;
}

function wordCounts(value: unknown): TrailActorRow['heavyFieldWords'] {
  const out: TrailActorRow['heavyFieldWords'] = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [field, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const pair = raw as Record<string, unknown>;
    out[field] = { before: count(pair.before), after: count(pair.after) };
  }
  return out;
}

/** Parse the function's rows. A row missing its id, time or action is dropped. Never throws. */
export function parseTrailRows(data: unknown): TrailActorRow[] {
  if (!Array.isArray(data)) return [];
  const rows: TrailActorRow[] = [];
  for (const raw of data) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    const id = text(row.id);
    const createdAt = text(row.created_at);
    const action = text(row.action);
    if (!id || !createdAt || !action || Number.isNaN(Date.parse(createdAt))) continue;
    rows.push({
      id,
      createdAt,
      action,
      status: text(row.status),
      actorKind: text(row.actor_kind),
      entityType: text(row.entity_type),
      entityId: text(row.entity_id),
      changedFields: stringList(row.changed_fields),
      heavyFieldsChanged: stringList(row.heavy_fields_changed),
      heavyFieldWords: wordCounts(row.heavy_field_words),
    });
  }
  return rows;
}

function words(n: number): string {
  return `${n} ${n === 1 ? 'word' : 'words'}`;
}

/** "Added 240 words", "Removed 30 words", or "410 to 520 words", per long field. */
export function wordNote(counts: TrailActorRow['heavyFieldWords']): string[] {
  const parts: string[] = [];
  for (const [field, { before, after }] of Object.entries(counts)) {
    const name = HEAVY_FIELD_NAMES[field] ?? field.replace(/_/g, ' ');
    const prefix = name ? `${name}: ` : '';
    if ((before ?? 0) === 0 && (after ?? 0) > 0) parts.push(`${prefix}added ${words(after ?? 0)}`);
    else if ((after ?? 0) === 0 && (before ?? 0) > 0)
      parts.push(`${prefix}removed ${words(before ?? 0)}`);
    else if (before !== null && after !== null && before !== after)
      parts.push(`${prefix}${before} to ${words(after)}`);
  }
  return parts;
}

function humanField(field: string): string {
  return field.replace(/_id$/, '').replace(/_/g, ' ');
}

/** "Changed status and assignee." from field names only; never a value. */
function fieldNote(row: TrailActorRow, counted: ReadonlySet<string>): string | null {
  const named = [...row.changedFields, ...row.heavyFieldsChanged.filter((f) => !counted.has(f))]
    .filter((f) => !QUIET_FIELDS.has(f))
    .map(humanField);
  if (named.length === 0) return null;
  const shown = named.slice(0, MAX_NAMED_FIELDS);
  const more = named.length - shown.length;
  if (more > 0) return `changed ${shown.join(', ')} and ${more} more`;
  const list =
    shown.length === 1
      ? shown[0]
      : `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
  return `changed ${list}`;
}

function sentence(parts: string[]): string | undefined {
  if (parts.length === 0) return undefined;
  const joined = parts.join('; ');
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`;
}

function labelled(
  entityType: string,
  entityId: string,
  labels: TeammateActivityLabels,
): { label?: string; recordType?: string; recordId?: string } {
  if (entityType === 'grant_application_sections') {
    const section = labels.sections.get(entityId);
    if (!section) return {};
    const app = section.applicationId ? labels.applications.get(section.applicationId) : undefined;
    const label = [app, section.title].filter((part): part is string => Boolean(part)).join(', ');
    // A section opens its application, which is where sections are edited.
    return section.applicationId
      ? {
          label: label || undefined,
          recordType: 'grant_application',
          recordId: section.applicationId,
        }
      : { label: label || undefined };
  }
  if (entityType === 'nonprofit_grant_applications') {
    const app = labels.applications.get(entityId);
    return app ? { label: app } : {};
  }
  return {};
}

/** Project one row to an entry, or null when it is not work on a record. Pure. */
export function projectTrailRow(
  row: TrailActorRow,
  labels: TeammateActivityLabels = NO_LABELS,
): TeammateActivityEntry | null {
  if (row.status && NOT_DONE.has(row.status.toLowerCase())) return null;
  const named = NAMED_ACTIONS[row.action];
  const trigger = /^(.+)_(insert|update|delete)$/.exec(row.action);
  const table = row.entityType ?? (trigger ? trigger[1] : null);
  const spec = table ? ENTITY_SPECS[table] : undefined;
  if (!named && !(trigger && spec && TRIGGER_VERBS[trigger[2]])) return null;

  const verb = named ? named.verb : TRIGGER_VERBS[(trigger as RegExpExecArray)[2]];
  const found = spec && table && row.entityId ? labelled(table, row.entityId, labels) : {};
  const object = found.label ?? (spec ? spec.noun : (named as { noun: string }).noun);
  const workspace = spec?.workspace ?? named?.workspace;

  const wordParts = wordNote(row.heavyFieldWords);
  const fields =
    trigger?.[2] === 'update' ? fieldNote(row, new Set(Object.keys(row.heavyFieldWords))) : null;
  const note = sentence([...wordParts, ...(fields ? [fields] : [])]);

  const entry: TeammateActivityEntry = {
    at: row.createdAt,
    verb,
    object,
    byPhil: isPhilActor(row.actorKind),
  };
  if (workspace) entry.workspace = workspace;
  if (note) entry.note = note;
  const recordType = found.recordType ?? spec?.recordType;
  const recordId = found.recordId ?? row.entityId;
  if (recordType && recordId) {
    entry.record = { entityType: recordType, entityId: recordId, sourceRowId: row.id };
    if (found.label) entry.record.label = found.label;
  }
  return entry;
}

/** Ids to look labels up for: sections, and applications named directly. */
export function labelIds(rows: readonly TrailActorRow[]): {
  sectionIds: string[];
  applicationIds: string[];
} {
  const sections = new Set<string>();
  const applications = new Set<string>();
  for (const row of rows) {
    if (!row.entityId) continue;
    if (row.entityType === 'grant_application_sections') sections.add(row.entityId);
    if (row.entityType === 'nonprofit_grant_applications') applications.add(row.entityId);
  }
  return { sectionIds: [...sections], applicationIds: [...applications] };
}
