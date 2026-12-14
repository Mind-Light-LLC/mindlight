/**
 * The Volunteer opportunity draft-payload contract.
 *
 * PURE TS: no React, no @api, no browser globals. Same rules as the Program
 * contract next door, for the same reason: the validated shape is the thing
 * Phil's staged-creation path would need, and a contract that reaches for the
 * DOM cannot be reused anywhere but a browser.
 *
 * The vocabularies live in `volunteerTaxonomy` and are re-exported here, so
 * every existing importer keeps working. The "taxonomy drift guard" cases in
 * the test file pin that id set against `CATEGORY_META`, the map the record
 * card renders from, so the two cannot drift apart silently.
 */
import {
  asRecord,
  defineDraftContract,
  isoDateOrNull,
  oneOf,
  requireNonEmpty,
} from '@features/creation-studio';
import type { DraftContract, DraftValidationIssue } from '@features/creation-studio';
import {
  VOLUNTEER_CATEGORY_EMOJI,
  VOLUNTEER_CATEGORY_OPTIONS,
  VOLUNTEER_RECURRENCE_OPTIONS,
  type VolunteerCategory,
} from './volunteerTaxonomy';

export * from './volunteerTaxonomy';

export const DEFAULT_VOLUNTEERS_NEEDED = 5;

export interface VolunteerOpportunityDraftPayload {
  title: string;
  description: string | null;
  category: string | null;
  /** Emoji, seeded from the category and overridable. */
  icon: string;
  is_virtual: boolean;
  location: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Calendar date, `YYYY-MM-DD`. Combined with the time on save. */
  start_date: string | null;
  /** Wall-clock time, `HH:MM`. */
  start_time: string | null;
  end_date: string | null;
  end_time: string | null;
  recurrence: string;
  volunteers_needed: number | null;
  skills_needed: string[];
  requirements: string | null;
  contact_name: string | null;
  contact_email: string | null;
  status: string;
}

function emptyVolunteerOpportunityDraft(): VolunteerOpportunityDraftPayload {
  return {
    title: '',
    description: null,
    category: null,
    icon: VOLUNTEER_CATEGORY_EMOJI.general,
    is_virtual: false,
    location: null,
    address: null,
    city: null,
    state: null,
    zip: null,
    latitude: null,
    longitude: null,
    start_date: null,
    start_time: null,
    end_date: null,
    end_time: null,
    recurrence: 'one_time',
    volunteers_needed: DEFAULT_VOLUNTEERS_NEEDED,
    skills_needed: [],
    requirements: null,
    contact_name: null,
    contact_email: null,
    status: 'active',
  };
}

function toStringOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** Keep numbers as-is (including negatives / NaN) so `check` can flag them. */
function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return value;
  const parsed = Number.parseFloat(String(value));
  return Number.isNaN(parsed) ? null : parsed;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());
}

/**
 * The emoji a category implies. Only consulted when a candidate carries no icon
 * of its own, so a draft Phil staged from `{ title, category }` still lands
 * with the mark the card renders, rather than the generic handshake.
 */
function defaultIconFor(category: unknown): string {
  const key = typeof category === 'string' ? category.trim() : '';
  return VOLUNTEER_CATEGORY_EMOJI[key as VolunteerCategory] ?? VOLUNTEER_CATEGORY_EMOJI.general;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Deliberately loose: one @, no spaces, a dot in the domain. Postgres is the real bar. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseVolunteerOpportunityDraft(
  candidate: Record<string, unknown>,
): VolunteerOpportunityDraftPayload {
  const empty = emptyVolunteerOpportunityDraft();
  const statusRaw = typeof candidate.status === 'string' ? candidate.status.trim() : '';
  const recurrenceRaw = typeof candidate.recurrence === 'string' ? candidate.recurrence.trim() : '';
  const iconRaw = typeof candidate.icon === 'string' ? candidate.icon.trim() : '';
  const icon = iconRaw === '' ? defaultIconFor(candidate.category) : iconRaw;
  return {
    title: typeof candidate.title === 'string' ? candidate.title : '',
    description: toStringOrNull(candidate.description),
    // Keep an unknown category value as-is so `check` can reject it.
    category:
      typeof candidate.category === 'string' && candidate.category.trim() !== ''
        ? candidate.category
        : null,
    icon,
    is_virtual: candidate.is_virtual === true,
    location: toStringOrNull(candidate.location),
    address: toStringOrNull(candidate.address),
    city: toStringOrNull(candidate.city),
    state: toStringOrNull(candidate.state),
    zip: toStringOrNull(candidate.zip),
    latitude: toNumberOrNull(candidate.latitude),
    longitude: toNumberOrNull(candidate.longitude),
    start_date: toStringOrNull(candidate.start_date),
    start_time: toStringOrNull(candidate.start_time),
    end_date: toStringOrNull(candidate.end_date),
    end_time: toStringOrNull(candidate.end_time),
    recurrence: recurrenceRaw === '' ? empty.recurrence : recurrenceRaw,
    volunteers_needed: toNumberOrNull(candidate.volunteers_needed),
    skills_needed: toStringArray(candidate.skills_needed),
    requirements: toStringOrNull(candidate.requirements),
    contact_name: toStringOrNull(candidate.contact_name),
    contact_email: toStringOrNull(candidate.contact_email),
    status: statusRaw === '' ? empty.status : statusRaw,
  };
}

/** At least one, and a whole person. Zero volunteers is not an opportunity. */
function atLeastOneVolunteer(value: number | null): DraftValidationIssue | null {
  if (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 1
  ) {
    return null;
  }
  return { field: 'volunteers_needed', message: 'Ask for at least one volunteer.' };
}

function wallClockTime(
  field: string,
  value: string | null,
  label: string,
): DraftValidationIssue | null {
  if (value === null) return null;
  if (TIME_PATTERN.test(value)) return null;
  return { field, message: `${label} must be a time like 09:30.` };
}

/**
 * The end cannot land before the start. Compared on the composed local
 * timestamp, so 9am-to-5pm on one day and a multi-day shift both read right.
 */
function endNotBeforeStart(draft: VolunteerOpportunityDraftPayload): DraftValidationIssue | null {
  const start = composeLocalTimestamp(draft.start_date, draft.start_time);
  const end = composeLocalTimestamp(draft.end_date, draft.end_time);
  if (start === null || end === null) return null;
  if (Date.parse(end) >= Date.parse(start)) return null;
  return { field: 'end_date', message: 'The end is before the start.' };
}

function emailShape(value: string | null): DraftValidationIssue | null {
  if (value === null || EMAIL_PATTERN.test(value)) return null;
  return { field: 'contact_email', message: 'Contact email does not look like an address.' };
}

function checkVolunteerOpportunityDraft(
  draft: VolunteerOpportunityDraftPayload,
): Array<DraftValidationIssue | null> {
  return [
    requireNonEmpty('title', draft.title, 'Opportunity title'),
    requireNonEmpty('category', draft.category, 'Category'),
    oneOf('category', draft.category, VOLUNTEER_CATEGORY_OPTIONS, 'Category'),
    oneOf('recurrence', draft.recurrence, VOLUNTEER_RECURRENCE_OPTIONS, 'Frequency'),
    isoDateOrNull('start_date', draft.start_date, 'Start date'),
    isoDateOrNull('end_date', draft.end_date, 'End date'),
    wallClockTime('start_time', draft.start_time, 'Start time'),
    wallClockTime('end_time', draft.end_time, 'End time'),
    endNotBeforeStart(draft),
    atLeastOneVolunteer(draft.volunteers_needed),
    emailShape(draft.contact_email),
  ];
}

export const VOLUNTEER_OPPORTUNITY_DRAFT_CONTRACT: DraftContract<VolunteerOpportunityDraftPayload> =
  defineDraftContract<VolunteerOpportunityDraftPayload>({
    recordType: 'volunteer_opportunity',
    empty: emptyVolunteerOpportunityDraft,
    parse: parseVolunteerOpportunityDraft,
    check: checkVolunteerOpportunityDraft,
  });

/**
 * A date plus an optional wall-clock time as a local-time string `Date` can
 * parse. A date with no time is local midnight, NOT `new Date('2026-09-01')`,
 * which ES parses as UTC midnight: west of Greenwich that stored a Saturday
 * shift as Friday, and the record card renders `start_date` through
 * `toLocaleDateString`, so the wrong day is what a person read back.
 */
export function composeLocalTimestamp(date: string | null, time: string | null): string | null {
  if (date === null) return null;
  const dayOnly = date.slice(0, 10);
  return `${dayOnly}T${time ?? '00:00'}`;
}

function toIsoOrNull(date: string | null, time: string | null): string | null {
  const local = composeLocalTimestamp(date, time);
  if (local === null) return null;
  const parsed = new Date(local);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/**
 * Create payload: exactly the `volunteer_opportunities` columns the shipped
 * create path already wrote, no wider. `nonprofit_id` is the caller's to add,
 * matching how the Programs sheet hands `handleSave` a column bag.
 *
 * Provenance is NOT carried. Programs nest `creation_context` inside
 * `workspace_config`; this table has no jsonb column to nest it in, and
 * inventing one is a migration, which the schema-truth rule gates behind a live
 * attestation. So the sheet does not show a provenance row it could not honour.
 */
export function toCreateData(draft: VolunteerOpportunityDraftPayload): Record<string, unknown> {
  return {
    title: draft.title.trim(),
    description: draft.description,
    category: draft.category,
    icon: draft.icon,
    location: draft.location,
    address: draft.address,
    city: draft.city,
    state: draft.state,
    zip: draft.zip,
    latitude: draft.latitude,
    longitude: draft.longitude,
    is_virtual: draft.is_virtual,
    start_date: toIsoOrNull(draft.start_date, draft.start_time),
    end_date: toIsoOrNull(draft.end_date, draft.end_time),
    recurrence: draft.recurrence,
    volunteers_needed: draft.volunteers_needed,
    skills_needed: draft.skills_needed,
    requirements: draft.requirements,
    contact_name: draft.contact_name,
    contact_email: draft.contact_email,
    status: draft.status,
  };
}

/** Read an existing record back into a draft, so the sheet can edit one later. */
export function opportunityRecordToDraft(
  record: Record<string, unknown>,
): VolunteerOpportunityDraftPayload {
  const source = asRecord(record) ?? {};
  const start = splitTimestamp(source.start_date);
  const end = splitTimestamp(source.end_date);
  return parseVolunteerOpportunityDraft({
    ...source,
    start_date: start.date,
    start_time: start.time,
    end_date: end.date,
    end_time: end.time,
  });
}

/** Split a stored ISO timestamp back into the local date and time the composer edits. */
function splitTimestamp(value: unknown): { date: string | null; time: string | null } {
  if (typeof value !== 'string' || value.trim() === '') return { date: null, time: null };
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return { date: null, time: null };
  const pad = (n: number): string => String(n).padStart(2, '0');
  return {
    date: `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`,
    time: `${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`,
  };
}
