import type { RealtimeChannel } from '@supabase/supabase-js';
import { api } from '@api/client';
import { classifyFolder, type Discipline } from '@lib/disciplines';
import { closeRealtimeChannel, openRealtimeChannel } from '@lib/realtime/realtimeChannel';

/**
 * The read and write side of file ingest results.
 *
 * Ingest is asynchronous: the upload dialog closes, then an Edge function reads
 * the document and (when it can) derives a title, a filing and a few cited
 * facts. This domain carries that result back to the person who uploaded it, and
 * carries their answer back down.
 *
 * THE GOVERNANCE SHAPE, which is the reason this file exists at all. Nothing in
 * the ingest pipeline writes `workspace_files`. A model proposed a title and a
 * folder; `applyDerivedFiling` is the ONLY thing that acts on that proposal, it
 * runs as the signed-in user under the ordinary RLS update policy, and it is
 * called from a click. `.claude/rules/phil.md` bars writing nonprofit rows from
 * a model loop without a governance path, and a person pressing a button is that
 * path. It also means a file never renames or refiles itself while nobody is
 * looking, which was the whole design tension in the ingest plan.
 */

/** The shape the card renders. Mirrors the closed schema the Edge function stores. */
export interface DerivedFact {
  fact: string;
  evidenceQuote: string;
}

export interface IngestSummary {
  workspaceFileId: string;
  status: string;
  tier: string;
  /** Null when no tier could read the bytes, or derivation did not run. */
  title: string | null;
  documentType: string | null;
  discipline: Discipline | null;
  folder: string | null;
  confidence: number;
  summary: string | null;
  facts: DerivedFact[];
  previousTitle: string | null;
}

interface DerivedPayload {
  title?: unknown;
  documentType?: unknown;
  discipline?: unknown;
  folder?: unknown;
  confidence?: unknown;
  summary?: unknown;
  facts?: unknown;
  previousTitle?: unknown;
}

interface ExtractionRow {
  workspace_file_id?: unknown;
  status?: unknown;
  extraction_tier?: unknown;
  derived?: unknown;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function facts(value: unknown): DerivedFact[] {
  if (!Array.isArray(value)) return [];
  const out: DerivedFact[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const item = entry as { fact?: unknown; evidenceQuote?: unknown };
    const fact = text(item.fact);
    const evidenceQuote = text(item.evidenceQuote);
    if (fact && evidenceQuote) out.push({ fact, evidenceQuote });
  }
  return out;
}

/**
 * Turn a realtime row into what the card shows, or null when there is nothing
 * worth interrupting someone for.
 *
 * A row with no derivation is not an error and is not shown: the file is stored
 * and listed either way, and a card that says "we read nothing and concluded
 * nothing" is noise. The one exception is a file we genuinely could not read,
 * which IS worth one quiet line, because otherwise the user believes Phil can
 * answer from a document Phil never saw.
 */
export function toIngestSummary(row: unknown): IngestSummary | null {
  if (typeof row !== 'object' || row === null) return null;
  const r = row as ExtractionRow;

  const workspaceFileId = text(r.workspace_file_id);
  const status = text(r.status);
  if (!workspaceFileId || !status) return null;
  if (status === 'pending') return null;

  const tier = text(r.extraction_tier) ?? 'none';
  const derived = (typeof r.derived === 'object' && r.derived !== null ? r.derived : {}) as
    DerivedPayload | Record<string, never>;

  const d = derived as DerivedPayload;
  const title = text(d.title);
  const summary = text(d.summary);

  // Nothing read AND nothing derived: worth telling them, once, plainly.
  if (!title && !summary && tier === 'none') {
    return {
      workspaceFileId,
      status,
      tier,
      title: null,
      documentType: null,
      discipline: null,
      folder: null,
      confidence: 0,
      summary: null,
      facts: [],
      previousTitle: null,
    };
  }
  if (!title && !summary) return null;

  const disciplineRaw = text(d.discipline);
  const discipline = disciplineRaw ? (disciplineRaw as Discipline) : null;
  const confidence = typeof d.confidence === 'number' ? d.confidence : 0;

  return {
    workspaceFileId,
    status,
    tier,
    title,
    documentType: text(d.documentType),
    discipline,
    folder: text(d.folder),
    confidence: Number.isFinite(confidence) ? confidence : 0,
    summary,
    facts: facts(d.facts),
    previousTitle: text(d.previousTitle),
  };
}

type IngestListener = (summary: IngestSummary) => void;

type IngestBusEntry = {
  channel: RealtimeChannel;
  listeners: Set<IngestListener>;
};

const ingestEntries = new Map<string, IngestBusEntry>();

/**
 * Listen for ingest results for one org. Returns an unsubscribe function.
 *
 * Multiplexed per org so concurrent consumers (`IngestSummaryHost` in the shell
 * and `EverythingTab` in Memory and files) share a single `file-ingest:<id>`
 * channel instead of colliding on the same Supabase topic after `subscribe()`.
 *
 * Deliberately live-only: there is no backfill query. The card is a notification
 * of something that just finished, not an inbox. A result the user misses is not
 * lost, it is on the file in the Files window, and treating it as an inbox would
 * mean either re-interrupting on every page load or a migration for a read flag.
 *
 * Realtime respects RLS, so the filter below is a bandwidth optimisation and not
 * the security boundary; the SELECT policy on the table is.
 */
export function subscribeToIngestResults(
  nonprofitId: string,
  onResult: IngestListener,
): () => void {
  if (!nonprofitId) return () => undefined;

  let entry = ingestEntries.get(nonprofitId);
  if (!entry) {
    const channel = openRealtimeChannel(`file-ingest:${nonprofitId}`);
    if (!channel) return () => undefined;

    const listeners = new Set<IngestListener>();
    entry = { channel, listeners };
    ingestEntries.set(nonprofitId, entry);

    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'workspace_file_extractions',
          filter: `nonprofit_id=eq.${nonprofitId}`,
        },
        (payload: { new?: unknown }) => {
          const summary = toIngestSummary(payload?.new);
          if (!summary) return;
          ingestEntries.get(nonprofitId)?.listeners.forEach((notify) => notify(summary));
        },
      )
      .subscribe();
  }

  entry.listeners.add(onResult);

  return () => {
    const current = ingestEntries.get(nonprofitId);
    if (!current) return;
    current.listeners.delete(onResult);
    if (current.listeners.size === 0) {
      ingestEntries.delete(nonprofitId);
      closeRealtimeChannel(current.channel);
    }
  };
}

export interface ApplyDerivedFilingInput {
  workspaceFileId: string;
  title?: string | null;
  discipline?: Discipline | null;
  folder?: string | null;
}

/**
 * Accept a proposal. Runs as the signed-in user, so the `workspace_files` update
 * policy is what authorizes it.
 *
 * Only the fields the caller passes are written, so accepting a title does not
 * silently also move the file. `classifyFolder` normalizes the pair exactly as
 * the upload path does, which keeps one taxonomy rather than two.
 */
export async function applyDerivedFiling(
  input: ApplyDerivedFilingInput,
): Promise<{ error: { message: string } | null }> {
  if (!input.workspaceFileId) return { error: { message: 'A file is required.' } };

  const patch: Record<string, string | null> = {};
  if (typeof input.title === 'string' && input.title.trim()) patch.title = input.title.trim();

  if (input.discipline !== undefined) {
    const path =
      input.discipline == null
        ? null
        : classifyFolder({
            explicit: input.discipline,
            explicitFolder: input.folder ?? undefined,
          });
    patch.discipline = path?.discipline ?? null;
    patch.folder = path?.folder ?? null;
  }

  if (Object.keys(patch).length === 0) return { error: null };

  const { error } = await api.supabase
    .from('workspace_files')
    .update(patch)
    .eq('id', input.workspaceFileId);

  return { error: error ? { message: error.message } : null };
}
