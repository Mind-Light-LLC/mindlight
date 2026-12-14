/**
 * Cases room reads: households, members, consents, case messages and checklist items.
 * Reads ride RLS, so a confidential household only reaches the people allowed to see it,
 * and every select policy already hides soft-deleted rows (deleted_at is null), so no read
 * filters on it again.
 * Row shapes live in casesRows.ts.
 */
import api from '@api/client';
import {
  CHECKLIST_COLUMNS,
  CONSENT_COLUMNS,
  HOUSEHOLD_COLUMNS,
  MEMBER_COLUMNS,
  MESSAGE_COLUMNS,
  toChecklistItem,
  toConsent,
  toHousehold,
  toMember,
  toMessage,
  type CaseFile,
  type CaseMessage,
  type ChecklistItem,
  type Household,
  type HouseholdMember,
  type ResidentConsent,
} from './casesRows';
import { missingInput, readOne, readRows, roomOk, type RoomResult } from './roomRead';

export * from './casesRows';

/** PostgREST filter syntax characters are dropped from a search term. */
function searchTerm(value: string): string {
  return value.replace(/[%_,()*\\.]/g, ' ').trim();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function uuids(ids: readonly string[]): string[] {
  return ids.filter((id) => UUID.test(id));
}

export interface HouseholdListOptions {
  search?: string;
  limit?: number;
}

export function listHouseholds(
  nonprofitId: string,
  options: HouseholdListOptions = {},
): Promise<RoomResult<Household[]>> {
  const bad = missingInput<Household[]>({ nonprofit: nonprofitId });
  if (bad) return Promise.resolve(bad);
  const term = searchTerm(options.search ?? '');
  return readRows(
    'Households',
    api.query('households', (q) => {
      let query = q.select(HOUSEHOLD_COLUMNS).eq('nonprofit_id', nonprofitId);
      if (term) query = query.ilike('display_name', `%${term}%`);
      return query.order('updated_at', { ascending: false }).limit(options.limit ?? 200);
    }),
    toHousehold,
  );
}

export function listHouseholdMembers(
  householdId: string,
  options: { includeFormer?: boolean } = {},
): Promise<RoomResult<HouseholdMember[]>> {
  const bad = missingInput<HouseholdMember[]>({ household: householdId });
  if (bad) return Promise.resolve(bad);
  return readRows(
    'Household members',
    api.query('household_members', (q) => {
      let query = q.select(MEMBER_COLUMNS).eq('household_id', householdId);
      if (!options.includeFormer) query = query.is('left_on', null);
      return query.order('joined_on', { ascending: true });
    }),
    toMember,
  );
}

/** Consents filed against the household, and those its members gave. */
export function listConsents(
  householdId: string,
  personIds: readonly string[] = [],
): Promise<RoomResult<ResidentConsent[]>> {
  const bad = missingInput<ResidentConsent[]>({ household: householdId });
  if (bad) return Promise.resolve(bad);
  if (!UUID.test(householdId)) return Promise.resolve(roomOk<ResidentConsent[]>([]));
  const people = uuids(personIds);
  const scope = people.length
    ? `household_id.eq.${householdId},person_id.in.(${people.join(',')})`
    : `household_id.eq.${householdId}`;
  return readRows(
    'Consents',
    api.query('resident_consents', (q) =>
      q
        .select(CONSENT_COLUMNS)
        .or(scope)

        .order('granted_at', { ascending: false }),
    ),
    toConsent,
  );
}

export function listCaseMessages(
  personIds: readonly string[],
  options: { before?: string; limit?: number } = {},
): Promise<RoomResult<CaseMessage[]>> {
  const people = uuids(personIds);
  if (!people.length) return Promise.resolve(roomOk<CaseMessage[]>([]));
  return readRows(
    'Case messages',
    api.query('case_messages', (q) => {
      let query = q.select(MESSAGE_COLUMNS).in('person_id', people);
      if (options.before) query = query.lt('occurred_at', options.before);
      return query.order('occurred_at', { ascending: false }).limit(options.limit ?? 50);
    }),
    toMessage,
  );
}

export function listChecklistItems(
  personIds: readonly string[],
): Promise<RoomResult<ChecklistItem[]>> {
  const people = uuids(personIds);
  if (!people.length) return Promise.resolve(roomOk<ChecklistItem[]>([]));
  return readRows(
    'Checklist',
    api.query('case_checklist_items', (q) =>
      q
        .select(CHECKLIST_COLUMNS)
        .in('person_id', people)

        .order('created_at', { ascending: true }),
    ),
    toChecklistItem,
  );
}

/** One household with everything its case file shows. Any failed part fails the whole. */
export async function getCaseFile(householdId: string): Promise<RoomResult<CaseFile>> {
  const bad = missingInput<CaseFile>({ household: householdId });
  if (bad) return bad;
  const household = await readOne(
    'This household',
    api.query('households', (q) => q.select(HOUSEHOLD_COLUMNS).eq('id', householdId).maybeSingle()),
    toHousehold,
  );
  if (!household.data) return { data: null, error: household.error };
  const members = await listHouseholdMembers(householdId);
  if (!members.data) return { data: null, error: members.error };
  const personIds = members.data.map((member) => member.personId);
  const [consents, checklist, messages] = await Promise.all([
    listConsents(householdId, personIds),
    listChecklistItems(personIds),
    listCaseMessages(personIds),
  ]);
  if (!consents.data) return { data: null, error: consents.error };
  if (!checklist.data) return { data: null, error: checklist.error };
  if (!messages.data) return { data: null, error: messages.error };
  return roomOk({
    household: household.data,
    members: members.data,
    consents: consents.data,
    checklist: checklist.data,
    messages: messages.data,
  });
}

/** Required items still open, which the checklist badge counts as missing. */
export function checklistMissingCount(items: readonly ChecklistItem[]): number {
  return items.filter((item) => item.required && item.status === 'open').length;
}

export interface ChecklistGroup {
  programId: string;
  programName: string | null;
  items: ChecklistItem[];
  missing: number;
}

export function groupChecklistByProgram(items: readonly ChecklistItem[]): ChecklistGroup[] {
  const groups = new Map<string, ChecklistGroup>();
  for (const item of items) {
    const group = groups.get(item.programId) ?? {
      programId: item.programId,
      programName: item.programName,
      items: [],
      missing: 0,
    };
    group.items.push(item);
    if (item.required && item.status === 'open') group.missing += 1;
    groups.set(item.programId, group);
  }
  return [...groups.values()];
}
