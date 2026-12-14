import { api } from '../client';

/**
 * Data module for `crm_contacts`: the org's contact records, which the donor
 * workspace merges with `donations` to build its donor aggregate.
 *
 * WHY THIS MODULE EXISTS, AND WHY IT PAGES.
 *
 * `useDonorList` used to read this table directly with `.limit(10000)`. That
 * number never took effect. PostgREST caps a response server-side, so the
 * request returned exactly 1,000 rows and the hook had no way to know more
 * existed: `data.length` was 1,000, no error came back, and the workspace
 * rendered a confident "1,000 donors" for an organisation holding 4,168
 * contacts. Three quarters of an imported list disappeared with nothing on
 * screen saying so, which is the worst possible failure for the case this
 * product needs to win: somebody moving their donor file off another platform.
 *
 * An exact round number coming back from a request that asked for ten times as
 * many is the signature of a server-side cap, and it is invisible to every
 * check the client can make. So the fix is not a bigger `.limit`, which is the
 * same bet with a different number. It is to page until a short page proves the
 * end, exactly as `domains/nonprofits.ts` `fetchAllNonprofits` already does for
 * the map, and to report the truncation explicitly when paging stops early.
 *
 * REACHABILITY. Every call runs as the signed-in user through the session
 * client. There is no service-role path here, so `crm_contacts` RLS is the only
 * authority. Introspected against prod 2026-08-06, not recalled:
 *   - rowsecurity = true.
 *   - "Contacts are viewable by associated nonprofit team" (cmd=r) restricts
 *     SELECT to `nonprofit_id IN (select nonprofit_id from nonprofit_team where
 *     profile_id = auth.uid())`. A caller therefore cannot read another org's
 *     contacts by passing its id, and this module deliberately does not widen
 *     that: the `nonprofit_id` argument narrows an already-scoped set.
 *   - INSERT and UPDATE policies exist for the same team; this module offers
 *     neither. It is read-only.
 *
 * NOTHING HERE THROWS. Every function resolves to `{ data, error }`, including
 * on a rejected promise, because a bare `await` on a throwing client is how a
 * failed read ends up rendering as an empty state instead of a problem.
 */

/** Columns the donor workspace actually reads. Introspected 2026-08-06. */
const CONTACT_COLUMNS =
  'id, first_name, last_name, email, phone, lgl_constituent_id, address_line1, address_city, address_state, address_zip, donor_type, org_name, total_given, gift_count, first_gift_date, last_gift_date, created_at, updated_at';

/**
 * Rows per request. Comfortably under PostgREST's cap so a full page is always
 * the server honouring the range rather than the server truncating it, which is
 * what makes "a short page means the end" a sound stopping rule.
 */
const PAGE_SIZE = 500;

/**
 * Ceiling on total rows pulled into the browser, so one enormous org cannot
 * stall the workspace or exhaust memory. Reaching it is reported as
 * `truncated`, never swallowed: the whole point of this module is that the
 * caller is told when it is not seeing everything.
 */
const MAX_CONTACTS = 50000;

export interface CrmContactRow {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  lgl_constituent_id: string | null;
  address_line1: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  donor_type: string | null;
  org_name: string | null;
  total_given: number | null;
  gift_count: number | null;
  first_gift_date: string | null;
  last_gift_date: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface CrmContactsResult {
  data: CrmContactRow[];
  error: { message: string } | null;
  /**
   * True when `MAX_CONTACTS` stopped the walk before the table did, so the
   * caller can SAY the list is partial. This is the field whose absence caused
   * the bug: silent truncation is only silent if nothing carries the fact.
   */
  truncated: boolean;
}

/**
 * `order` returns the same shape it was called on, because the stable sort
 * below chains two of them (`last_name`, then `id` as the tiebreak).
 */
interface PagedQuery {
  order: (col: string, opts: { ascending: boolean }) => PagedQuery;
  range: (
    from: number,
    to: number,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
}

interface PagedClient {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => PagedQuery;
    };
  };
}

function client(): PagedClient {
  return api.supabase as unknown as PagedClient;
}

function asError(e: unknown): { message: string } {
  return { message: e instanceof Error ? e.message : String(e) };
}

function rows(data: unknown): CrmContactRow[] {
  return Array.isArray(data) ? (data as CrmContactRow[]) : [];
}

/**
 * Every contact in one org, walked page by page.
 *
 * Returns what it managed to read on a mid-walk failure rather than discarding
 * it, paired with the error, so a flaky connection degrades to "some contacts
 * and a stated problem" instead of "no contacts and a blank page". A partial
 * read is still partial: `error` being non-null is how the caller knows.
 */
export async function listCrmContacts(nonprofitId: string): Promise<CrmContactsResult> {
  if (!nonprofitId) return { data: [], error: null, truncated: false };

  const all: CrmContactRow[] = [];
  let from = 0;

  try {
    for (;;) {
      const res = await client()
        .from('crm_contacts')
        .select(CONTACT_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        // A stable, total order. Without one, two pages can overlap or skip:
        // Postgres is free to return equal-keyed rows in any order per query,
        // and `last_name` alone is not unique. `id` breaks every tie.
        .order('last_name', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (res.error) return { data: all, error: res.error, truncated: false };

      const page = rows(res.data);
      all.push(...page);

      // A short page is the end of the table. A full page might not be.
      if (page.length < PAGE_SIZE) return { data: all, error: null, truncated: false };
      if (all.length >= MAX_CONTACTS) return { data: all, error: null, truncated: true };

      from += PAGE_SIZE;
    }
  } catch (e) {
    return { data: all, error: asError(e), truncated: false };
  }
}
