import api from '@api/client';
import { getCurrentUserId } from './entityCreation';
import { isWorkspaceCardTab } from './widgets/workspaceCardCatalog';
import type { WorkspaceCardTab } from './widgets/workspaceCardCatalog';

/**
 * When the signed-in person last opened each workspace page of an organization,
 * from public.workspace_page_visits (migration 20261110080045). Home's "Since
 * you last looked" starts from it.
 *
 * Each person reads and writes only their own visits, and only for an
 * organization they belong to. The database's policies decide that; the user
 * filter below only keeps this read to one person if a policy ever widens.
 */

/** A person has one row per page, so a read of this many is never capped in practice. */
const VISIT_READ_CAP = 50;

export interface WorkspacePageVisit {
  pageKey: WorkspaceCardTab;
  /** The latest visit, by the server's clock. */
  lastVisitedAt: string;
}

export interface MarkedPageVisit {
  pageKey: WorkspaceCardTab;
  /** The visit before this one, or null on a first visit. "Since you last looked" starts here. */
  previousVisitAt: string | null;
  /** This visit, by the server's clock. */
  visitedAt: string;
}

/** `not_available` means the database change behind visits is not applied yet. */
export type PageVisitErrorCode =
  'not_available' | 'signed_out' | 'forbidden' | 'invalid_input' | 'unexpected_shape' | 'database';

export interface PageVisitResult<T> {
  data: T | null;
  error: { code: PageVisitErrorCode; message: string } | null;
}

/** PostgREST and Postgres codes for a table or function the database does not have yet. */
const NOT_APPLIED = new Set(['PGRST202', 'PGRST205', '42883', '42P01']);

function fail<T>(code: PageVisitErrorCode, message: string): PageVisitResult<T> {
  return { data: null, error: { code, message } };
}

function failureFrom<T>(error: unknown, notYet: string, failed: string): PageVisitResult<T> {
  const code =
    typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  if (NOT_APPLIED.has(code)) return fail('not_available', notYet);
  if (code === '42501') {
    return fail('forbidden', 'Only a member of this organization can keep visits here.');
  }
  return fail('database', failed);
}

function isTime(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

/** Rows for pages this build does not know are left out, as unknown cards are. */
function toVisits(rows: unknown): WorkspacePageVisit[] | null {
  if (!Array.isArray(rows)) return null;
  const visits: WorkspacePageVisit[] = [];
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) return null;
    const { page_key: pageKey, last_visited_at: lastVisitedAt } = row as Record<string, unknown>;
    if (typeof pageKey !== 'string' || !isTime(lastVisitedAt)) return null;
    if (isWorkspaceCardTab(pageKey)) visits.push({ pageKey, lastVisitedAt });
  }
  return visits;
}

function validOrg(nonprofitId: unknown): nonprofitId is string {
  return typeof nonprofitId === 'string' && nonprofitId.trim().length > 0;
}

/** The signed-in person's latest visit to each page of one organization. */
async function lastVisits(nonprofitId: string): Promise<PageVisitResult<WorkspacePageVisit[]>> {
  if (!validOrg(nonprofitId)) return fail('invalid_input', 'A nonprofit is required.');
  const userId = await getCurrentUserId();
  if (!userId) return fail('signed_out', 'Sign in to see your last visits.');
  const res = await api.query('workspace_page_visits', (q) =>
    q
      .select('page_key, last_visited_at')
      .eq('nonprofit_id', nonprofitId)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .limit(VISIT_READ_CAP),
  );
  if (res.error) {
    return failureFrom(
      res.error,
      'Your last visits are not available yet.',
      'Your last visits could not be loaded.',
    );
  }
  const visits = toVisits(res.data);
  if (!visits) {
    return fail('unexpected_shape', 'Your last visits came back in an unexpected shape.');
  }
  return { data: visits, error: null };
}

/**
 * Record that the signed-in person opened a page now, by the server's clock, and
 * return the visit before it. Call it once when the page opens; read
 * `previousVisitAt` for "Since you last looked".
 */
async function markVisited(
  nonprofitId: string,
  pageKey: WorkspaceCardTab,
): Promise<PageVisitResult<MarkedPageVisit>> {
  if (!validOrg(nonprofitId) || !isWorkspaceCardTab(pageKey)) {
    return fail('invalid_input', 'A nonprofit and a workspace page are required.');
  }
  if (!(await getCurrentUserId())) return fail('signed_out', 'Sign in to keep your visits.');
  const res = await api.rpc('mark_workspace_page_visit', {
    p_nonprofit_id: nonprofitId,
    p_page_key: pageKey,
  });
  if (res.error) {
    return failureFrom(
      res.error,
      'Your last visit is not available yet.',
      'This visit could not be saved.',
    );
  }
  const row: unknown = Array.isArray(res.data) && res.data.length === 1 ? res.data[0] : null;
  if (typeof row !== 'object' || row === null) {
    return fail('unexpected_shape', 'Your visit came back in an unexpected shape.');
  }
  const { previous_visit_at: previous, visited_at: visitedAt } = row as Record<string, unknown>;
  const previousVisitAt = previous === null ? null : isTime(previous) ? previous : undefined;
  if (!isTime(visitedAt) || previousVisitAt === undefined) {
    return fail('unexpected_shape', 'Your visit came back in an unexpected shape.');
  }
  return { data: { pageKey, previousVisitAt, visitedAt }, error: null };
}

export const workspacePageVisitsApi = { lastVisits, markVisited };
