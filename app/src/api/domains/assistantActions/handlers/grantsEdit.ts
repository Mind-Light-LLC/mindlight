/**
 * Client writes for Phil's grants edit tools (area cell PHIL-EDIT-GRANTS).
 *
 *   grant_application_set_status    one application's pipeline stage
 *   grant_application_set_deadline  its own deadline (`reminder_date`)
 *   grant_application_set_owner     who owns it (`assignee_id`)
 *   grant_application_update        amount awarded and notes
 *   grant_milestone_update          one milestone; "remove" is status skipped
 *   grant_milestone_add             a milestone on one application
 *
 * WHEN THIS RUNS. Only after approval. Phil stages these on the Edge as
 * `commits_on_approve` actions with a fail-closed Edge handler; the work-item
 * bridge files them as `pending_approval` work items, and
 * `assistantActions.executeWorkItem` claims the approval server side
 * (`work-item-approve`, approver floor) BEFORE it calls a handler here. None of
 * these names is on the LAM auto-exec allowlist, so no live runner calls them.
 * Each handler also refuses unless `executeImmediately` is true: `execute()`
 * strips that key from untrusted payloads and only `executeWorkItem` sets it,
 * so these names cannot be run around the approval even while they are absent
 * from the client `WRITE_ACTIONS` gate list.
 *
 * TENANT SCOPE. Every read and write is constrained to `nonprofitId` (the
 * work item's own org), and runs as the signed-in approver under RLS:
 * applications need `feature:grant_orchestrator`, milestones need team
 * membership. A teammate id is checked against this org's active team before it
 * is written, because the assignee foreign key does not check the org.
 *
 * STALE. The staged args carry `__from`, the values the approver saw. Each edit
 * re-reads the row and refuses, writing nothing, if an edited field moved.
 *
 * No hard delete anywhere. No `any`, no em dashes.
 */

import api from '../../../client';
import type { AssistantActionHandler, AssistantActionResult } from '../../assistantActionsTypes';
import {
  APPLICATION_TOOL_FIELDS,
  MILESTONE_FIELDS,
  NEW_MILESTONE_FIELDS,
  buildPatch,
  recordId,
  type FieldSpec,
  type FieldValue,
} from './grantsEditFields';
import { editedStaleRefusal } from './grantsEditStale';

type Row = Record<string, unknown>;
interface DbResult {
  data: unknown;
  error: { message: string } | null;
}
interface Query extends PromiseLike<DbResult> {
  select(columns: string): Query;
  eq(column: string, value: string): Query;
  limit(count: number): Query;
  maybeSingle(): PromiseLike<DbResult>;
  single(): PromiseLike<DbResult>;
}
interface Table {
  select(columns: string): Query;
  update(values: Row): Query;
  insert(values: Row): Query;
}
interface EditClient {
  from(table: string): Table;
  auth: { getUser(): Promise<{ data: { user: { id: string } | null } | null }> };
}

const APPLICATIONS = 'nonprofit_grant_applications';
const MILESTONES = 'grant_application_milestones';
const NOTHING = 'Nothing changed.';

function client(): EditClient | null {
  return (api.supabase as unknown as EditClient | null | undefined) ?? null;
}

function refuse(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

function firstRow(data: unknown): Row | null {
  if (Array.isArray(data)) return (data[0] as Row | undefined) ?? null;
  return data && typeof data === 'object' ? (data as Row) : null;
}

function changedLabels(fields: readonly FieldSpec[], keys: readonly string[]): string {
  return fields
    .filter((f) => keys.includes(f.key))
    .map((f) => f.label.toLowerCase())
    .join(', ');
}

/** One row of `table` by id, constrained to the caller's org. */
async function readOwned(
  db: EditClient,
  table: string,
  columns: readonly string[],
  id: string,
  nonprofitId: string,
): Promise<{ ok: true; row: Row; message?: undefined } | { ok: false; message: string }> {
  const select = [...new Set(['id', ...columns])].join(', ');
  const res = await db
    .from(table)
    .select(select)
    .eq('id', id)
    .eq('nonprofit_id', nonprofitId)
    .limit(1);
  if (res.error) return { ok: false, message: `I could not read the current record. ${NOTHING}` };
  const row = firstRow(res.data);
  if (!row)
    return { ok: false, message: `I could not find that record in this workspace. ${NOTHING}` };
  return { ok: true, row };
}

/** True when the id names an active member of this org's team. */
async function isActiveMember(
  db: EditClient,
  nonprofitId: string,
  column: 'id' | 'profile_id',
  value: string,
): Promise<boolean> {
  const res = await db
    .from('nonprofit_team')
    .select('id')
    .eq(column, value)
    .eq('nonprofit_id', nonprofitId)
    .eq('status', 'active')
    .limit(1);
  return !res.error && firstRow(res.data) !== null;
}

const NOT_A_MEMBER = `That teammate is not an active member of this workspace. ${NOTHING}`;
const NOT_APPROVED = `This change runs only from an approved request. ${NOTHING}`;

/** True only on the approved work-item path (see the module note). */
function approved(payload: Row): boolean {
  return payload.executeImmediately === true;
}

/** Shared path of both edits: validate, read, stale check, member check, write. */
async function editOwned(
  payload: Row,
  nonprofitId: string,
  spec: {
    table: string;
    idKey: string;
    fields: readonly FieldSpec[];
    memberKey: string;
    memberColumn: 'id' | 'profile_id';
    noun: string;
  },
): Promise<AssistantActionResult> {
  if (!approved(payload)) return refuse(NOT_APPROVED);
  const db = client();
  if (!db || !nonprofitId) return refuse(`I need an active workspace for that. ${NOTHING}`);
  const id = recordId(payload[spec.idKey]);
  if (!id) return refuse(`I need to know which ${spec.noun} to change. ${NOTHING}`);
  const patch = buildPatch(payload, spec.fields);
  if (!patch.ok) return refuse(`${patch.message} ${NOTHING}`);
  const keys = Object.keys(patch.value);
  if (keys.length === 0) return refuse(`There was no change to make. ${NOTHING}`);

  const current = await readOwned(db, spec.table, keys, id, nonprofitId);
  if (!current.ok) return refuse(current.message);
  const stale = editedStaleRefusal(payload, keys, current.row);
  if (stale) return refuse(stale);

  const member = patch.value[spec.memberKey];
  if (
    typeof member === 'string' &&
    !(await isActiveMember(db, nonprofitId, spec.memberColumn, member))
  ) {
    return refuse(NOT_A_MEMBER);
  }

  const res = await db
    .from(spec.table)
    .update(patch.value)
    .eq('id', id)
    .eq('nonprofit_id', nonprofitId)
    .select('id')
    .maybeSingle();
  if (res.error || !firstRow(res.data)) {
    return refuse(`I could not save that change; you may not have access to edit it. ${NOTHING}`);
  }
  return {
    success: true,
    data: { id, changed: keys },
    message: `Updated the ${spec.noun}: ${changedLabels(spec.fields, keys)}.`,
  };
}

/** The handler for one application tool, writing only that tool's fields. */
function applicationTool(fields: readonly FieldSpec[]): AssistantActionHandler {
  return (payload, nonprofitId) =>
    editOwned(payload, nonprofitId, {
      table: APPLICATIONS,
      idKey: 'application_id',
      fields,
      memberKey: 'assignee_id',
      memberColumn: 'id',
      noun: 'grant application',
    });
}

const updateMilestone: AssistantActionHandler = (payload, nonprofitId) =>
  editOwned(payload, nonprofitId, {
    table: MILESTONES,
    idKey: 'milestone_id',
    fields: MILESTONE_FIELDS,
    memberKey: 'owner_profile_id',
    memberColumn: 'profile_id',
    noun: 'milestone',
  });

const addMilestone: AssistantActionHandler = async (payload, nonprofitId) => {
  if (!approved(payload)) return refuse(NOT_APPROVED);
  const db = client();
  if (!db || !nonprofitId) return refuse(`I need an active workspace for that. ${NOTHING}`);
  const applicationId = recordId(payload.application_id);
  if (!applicationId)
    return refuse(`I need to know which grant application this is for. ${NOTHING}`);
  const patch = buildPatch(payload, NEW_MILESTONE_FIELDS);
  if (!patch.ok) return refuse(`${patch.message} ${NOTHING}`);
  const title: FieldValue | undefined = patch.value.title;
  if (typeof title !== 'string') return refuse(`A new milestone needs a name. ${NOTHING}`);

  const app = await readOwned(db, APPLICATIONS, [], applicationId, nonprofitId);
  if (!app.ok) return refuse(app.message);
  const owner = patch.value.owner_profile_id;
  if (typeof owner === 'string' && !(await isActiveMember(db, nonprofitId, 'profile_id', owner))) {
    return refuse(NOT_A_MEMBER);
  }
  const { data: auth } = await db.auth.getUser();
  const userId = auth?.user?.id;
  if (!userId) return refuse(`I could not confirm who is approving this. ${NOTHING}`);

  const res = await db
    .from(MILESTONES)
    .insert({
      ...patch.value,
      nonprofit_id: nonprofitId,
      application_id: applicationId,
      status: 'pending',
      source: 'phil',
      created_by: userId,
    })
    .select('id')
    .single();
  const row = firstRow(res.data);
  if (res.error || !row) {
    return refuse(`I could not add that milestone; you may not have access. ${NOTHING}`);
  }
  return {
    success: true,
    data: { id: row.id, applicationId },
    message: `Added the milestone "${title}".`,
  };
};

export const grantEditHandlers: Record<string, AssistantActionHandler> = {
  ...Object.fromEntries(
    Object.entries(APPLICATION_TOOL_FIELDS).map(([name, fields]) => [
      name,
      applicationTool(fields),
    ]),
  ),
  grant_milestone_update: updateMilestone,
  grant_milestone_add: addMilestone,
};
