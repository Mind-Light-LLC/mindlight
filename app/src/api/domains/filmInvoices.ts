/**
 * @module api/domains/filmInvoices
 *
 * Mind Light Films accounts receivable, from the browser's side.
 *
 * Two different callers with two different paths, on purpose:
 *
 *   A film CLIENT reads their own invoices STRAIGHT FROM THE TABLE. RLS on
 *   `film_invoices` grants `authenticated` SELECT scoped to `owner_id`, so the
 *   database is the guard and no edge function is involved. The alternative was
 *   widening `get-invoices`, whose IDOR guard only recognizes donor profiles and
 *   nonprofit team members; loosening a working guard to admit a third identity
 *   class is how those break.
 *
 *   STAFF create and list through `stripe-api`, behind `assertPlatformAdmin`
 *   (profiles.user_type = 'platform_admin' AND a verified @mindlight.studio
 *   email). Creating an invoice is never a browser-side privilege.
 *
 * A client cannot write here at all: INSERT and UPDATE are not granted to
 * `authenticated` on `film_invoices`, so there is no save function in this file
 * and there should never be one. See
 * .claude/plans/2026-08-22-film-invoicing/schema-attestation.md.
 *
 * `film_invoices` lands with this cell's migration, so it is not yet in the
 * generated Database types; the read below goes through an untyped view of the
 * same client, scoped to this module, exactly as filmBriefs.ts does. When
 * /land applies the migration and `types:supabase` regenerates, the cast can be
 * deleted without changing any caller.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@lib/supabaseClient';
import api from '@api/client';

export type FilmInvoiceStatus = 'draft' | 'open' | 'paid' | 'void' | 'uncollectible';
export type FilmInvoiceKind = 'deposit' | 'balance' | 'full';

export interface FilmInvoiceRecord {
  id: string;
  stripeInvoiceId: string;
  projectTitle: string | null;
  description: string | null;
  kind: FilmInvoiceKind;
  bandId: string | null;
  /** Whole cents, as Stripe holds it. Format at the edge of the UI, not here. */
  amountDueCents: number;
  amountPaidCents: number;
  currency: string;
  status: FilmInvoiceStatus;
  dueAt: string | null;
  paidAt: string | null;
  createdAt: string | null;
  /** Where the client actually pays. Null until Stripe finalizes the invoice. */
  hostedInvoiceUrl: string | null;
  invoicePdfUrl: string | null;
}

export interface ListFilmInvoicesResult {
  ok: boolean;
  invoices: FilmInvoiceRecord[];
  error?: string;
}

export interface CreateFilmInvoiceArgs {
  clientEmail: string;
  clientName?: string | null;
  orgName?: string | null;
  kind: FilmInvoiceKind;
  bandId?: string | null;
  projectTitle: string;
  description?: string | null;
  amountUsd: number;
  daysUntilDue?: number;
  /** False creates the invoice without emailing it, so it can be reviewed. */
  sendNow?: boolean;
  /** Stable across retries so a double-submit cannot bill a client twice. */
  idempotencyKey?: string;
}

export interface CreateFilmInvoiceResult {
  ok: boolean;
  hostedInvoiceUrl?: string | null;
  stripeInvoiceId?: string;
  sent?: boolean;
  clientAccountCreated?: boolean;
  error?: string;
}

const LOAD_FAILED = 'Could not load your invoices.';

/**
 * A bound, because `@api` does not throw: an unbounded read that errors comes
 * back as an empty list and renders as "nothing outstanding", which is the one
 * wrong answer a billing page can give. 200 is far past what any film client
 * will ever have; a production is a handful of invoices, not a feed.
 */
const MAX_CLIENT_INVOICES = 200;

const SELECT_COLUMNS =
  'id, stripe_invoice_id, project_title, description, kind, band_id, amount_due_cents, amount_paid_cents, currency, status, due_at, paid_at, created_at, hosted_invoice_url, invoice_pdf_url';

/** See the module note: typed access arrives with the generated types. */
const untyped = (): SupabaseClient | null => supabase as unknown as SupabaseClient | null;

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const STATUSES: readonly string[] = ['draft', 'open', 'paid', 'void', 'uncollectible'];
const KINDS: readonly string[] = ['deposit', 'balance', 'full'];

/**
 * Map one row without trusting it. An unrecognized status reads as 'open'
 * rather than throwing: a client looking at their bill should see the bill even
 * if Stripe adds a status we have not taught this file about yet.
 */
function readInvoice(row: Record<string, unknown>): FilmInvoiceRecord {
  const status = STATUSES.includes(String(row.status)) ? (row.status as FilmInvoiceStatus) : 'open';
  const kind = KINDS.includes(String(row.kind)) ? (row.kind as FilmInvoiceKind) : 'full';
  return {
    id: String(row.id ?? ''),
    stripeInvoiceId: String(row.stripe_invoice_id ?? ''),
    projectTitle: str(row.project_title),
    description: str(row.description),
    kind,
    bandId: str(row.band_id),
    amountDueCents: int(row.amount_due_cents),
    amountPaidCents: int(row.amount_paid_cents),
    currency: str(row.currency) ?? 'usd',
    status,
    dueAt: str(row.due_at),
    paidAt: str(row.paid_at),
    createdAt: str(row.created_at),
    hostedInvoiceUrl: str(row.hosted_invoice_url),
    invoicePdfUrl: str(row.invoice_pdf_url),
  };
}

/**
 * The signed-in client's own invoices, newest first, bounded. Never throws.
 *
 * No `owner_id` filter is passed and none is needed: the RLS policy is
 * `owner_id = auth.uid()`, so an unfiltered select returns exactly the caller's
 * rows. Adding a client-supplied id here would imply the filter is the guard,
 * which it is not.
 */
export async function getMyFilmInvoices(
  limit = MAX_CLIENT_INVOICES,
): Promise<ListFilmInvoicesResult> {
  const client = untyped();
  if (!client) return { ok: false, invoices: [], error: LOAD_FAILED };

  try {
    const { data, error } = await client
      .from('film_invoices')
      .select(SELECT_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return { ok: false, invoices: [], error: LOAD_FAILED };
    return {
      ok: true,
      invoices: (data ?? []).map((r) => readInvoice(r as Record<string, unknown>)),
    };
  } catch {
    return { ok: false, invoices: [], error: LOAD_FAILED };
  }
}

/** Staff only. The edge function re-checks; this is not the guard. */
export async function listAllFilmInvoices(limit = 50): Promise<ListFilmInvoicesResult> {
  const { data, error } = await api.invoke('stripe-api', { action: 'film-invoice-list', limit });
  if (error) return { ok: false, invoices: [], error: error.message || LOAD_FAILED };
  const rows = Array.isArray(data?.invoices) ? data.invoices : [];
  return { ok: true, invoices: rows.map((r: Record<string, unknown>) => readInvoice(r)) };
}

/**
 * Staff only: create, finalize, and (by default) email one invoice.
 *
 * `assertPlatformAdmin` runs inside the edge function before any argument is
 * read. Nothing on this side is a permission check.
 */
export async function createFilmInvoice(
  args: CreateFilmInvoiceArgs,
): Promise<CreateFilmInvoiceResult> {
  const { data, error } = await api.invoke('stripe-api', {
    action: 'film-invoice-create',
    ...args,
  });
  if (error) return { ok: false, error: error.message || 'Could not create the invoice.' };
  return {
    ok: true,
    hostedInvoiceUrl: data?.hostedInvoiceUrl ?? null,
    stripeInvoiceId: data?.stripeInvoiceId,
    sent: Boolean(data?.sent),
    clientAccountCreated: Boolean(data?.clientAccountCreated),
  };
}

/** $4,500.00 style. Cents in, because that is what the row holds. */
export function formatInvoiceAmount(cents: number, currency = 'usd'): string {
  return (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
  });
}
