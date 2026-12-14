import { api } from '../../client';

/**
 * Save a grant Phil found on the live web into the org's tracked grants.
 *
 * Before this, "Save opportunity" on a grant card sent a chat message carrying
 * only the program name and source link, so everything the card had read off the
 * funder's page (amount, deadlines, eligibility, fine print, why it fits) was lost
 * the moment the director acted on it. This writes the row the Grants board and
 * the live lookup's own dedupe already read: `nonprofit_grant_applications`, as
 * `researching`, with the card's facts in `extracted_data` under one namespaced
 * key and the source page and citations kept beside them as provenance.
 *
 * Honesty rules:
 *   - The click on Save is the explicit confirmation; nothing here runs unasked.
 *   - `amount_requested` is never set. The card states what the funder awards,
 *     not what this org will ask for, and those are different numbers.
 *   - `deadline` is set only from a real calendar date. "Rolling" or "Unknown"
 *     leaves it empty rather than inventing one.
 *   - An opportunity already tracked under the same funder and program is not
 *     written twice; the caller is told it was already there.
 *
 * Columns verified against migrations: `nonprofit_grant_applications` (funder_name,
 * grant_name, title, status including `researching`, deadline timestamptz,
 * focus_area, notes, extracted_data jsonb). Insert RLS requires the
 * `feature:grant_orchestrator` capability, so a member without it gets an error
 * back, never a silent write.
 *
 * No `any`. No em dashes.
 */

export const DISCOVERY_EXTRACT_KEY = 'phil_live_lookup_v1';

/** The card fields the save reads; a structural subset of `PhilCard`. */
export interface DiscoveredGrantCard {
  id: string;
  title?: string;
  data?: Record<string, unknown>;
  citations?: readonly unknown[];
}

export interface DiscoveredGrantRow {
  nonprofit_id: string;
  funder_name: string;
  grant_name: string;
  title: string;
  status: 'researching';
  deadline: string | null;
  focus_area: string | null;
  notes: string;
  extracted_data: Record<string, unknown>;
}

export type DiscoveredGrantSaveResult =
  | { status: 'saved'; id: string; program: string }
  | { status: 'already_tracked'; id: string; program: string }
  | { status: 'error'; message: string };

const NOT_STATED = 'Not stated';

function text(value: unknown): string {
  return typeof value === 'string' && value.trim() && value.trim() !== NOT_STATED
    ? value.trim()
    : '';
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
    : [];
}

/** A real calendar date as ISO, or null for "Rolling", "Unknown", or prose. */
export function deadlineIso(value: unknown): string | null {
  const raw = text(value);
  if (!raw || !/\d{4}/.test(raw)) return null;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

function citationUrls(citations: readonly unknown[] | undefined): string[] {
  if (!Array.isArray(citations)) return [];
  const urls: string[] = [];
  for (const citation of citations) {
    if (citation && typeof citation === 'object' && 'url' in citation) {
      const url = (citation as { url?: unknown }).url;
      if (typeof url === 'string' && url.startsWith('https://')) urls.push(url);
    }
  }
  return urls;
}

/** Pure: the row a Save writes, or null when the card names no funder or program. */
export function buildDiscoveredGrantRow(
  nonprofitId: string,
  card: DiscoveredGrantCard,
  savedAtIso: string,
): DiscoveredGrantRow | null {
  const data = card.data ?? {};
  const funder = text(data.funderName) || text(card.title);
  const program = text(data.program);
  if (!nonprofitId || !funder || !program) return null;
  const sourceUrl = text(data.sourceUrl);
  const focusAreas = stringList(data.focusAreas);
  return {
    nonprofit_id: nonprofitId,
    funder_name: funder,
    grant_name: program,
    title: program,
    status: 'researching',
    deadline: deadlineIso(data.fullProposalDeadline) ?? deadlineIso(data.deadline),
    focus_area: focusAreas.length > 0 ? focusAreas.join(', ') : null,
    notes: sourceUrl
      ? `Saved from Phil's live grant lookup. Read it on the funder's page: ${sourceUrl}`
      : "Saved from Phil's live grant lookup.",
    extracted_data: {
      [DISCOVERY_EXTRACT_KEY]: {
        saved_at: savedAtIso,
        source: 'phil.find_grants_live',
        card_id: card.id,
        source_url: sourceUrl || null,
        citation_urls: citationUrls(card.citations),
        facts: { ...data },
      },
    },
  };
}

interface QueryResult<T> {
  data: T | null;
  error: { message: string } | null;
}

interface GrantSaveClient {
  from(table: 'nonprofit_grant_applications'): {
    select(columns: 'id'): {
      eq(
        column: 'nonprofit_id',
        value: string,
      ): {
        eq(
          column: 'funder_name',
          value: string,
        ): {
          eq(
            column: 'grant_name',
            value: string,
          ): { limit(count: number): PromiseLike<QueryResult<Array<{ id: string }>>> };
        };
      };
    };
    insert(row: DiscoveredGrantRow): {
      select(columns: 'id'): { single(): PromiseLike<QueryResult<{ id: string }>> };
    };
  };
}

function defaultClient(): GrantSaveClient {
  return api.supabase as unknown as GrantSaveClient;
}

/** Persist a discovered grant card as a tracked grant. Never throws. */
export async function saveDiscoveredGrantOpportunity(
  nonprofitId: string,
  card: DiscoveredGrantCard,
  deps: { client?: GrantSaveClient; now?: () => Date } = {},
): Promise<DiscoveredGrantSaveResult> {
  const row = buildDiscoveredGrantRow(
    nonprofitId,
    card,
    (deps.now?.() ?? new Date()).toISOString(),
  );
  if (!row) {
    return { status: 'error', message: 'This card does not name a funder and program to save.' };
  }
  const client = deps.client ?? defaultClient();
  try {
    const existing = await client
      .from('nonprofit_grant_applications')
      .select('id')
      .eq('nonprofit_id', row.nonprofit_id)
      .eq('funder_name', row.funder_name)
      .eq('grant_name', row.grant_name)
      .limit(1);
    if (existing.error) return { status: 'error', message: existing.error.message };
    const found = existing.data?.[0];
    if (found) return { status: 'already_tracked', id: found.id, program: row.grant_name };

    const inserted = await client
      .from('nonprofit_grant_applications')
      .insert(row)
      .select('id')
      .single();
    if (inserted.error || !inserted.data) {
      return { status: 'error', message: inserted.error?.message ?? 'The save returned no row.' };
    }
    return { status: 'saved', id: inserted.data.id, program: row.grant_name };
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'The save failed.',
    };
  }
}
