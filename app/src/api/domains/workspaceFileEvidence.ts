import { api } from '../client';

type EvidenceResult = { data: FileEvidence | null; error: { message: string } | null };
const failure = (): EvidenceResult => ({
  data: null,
  error: { message: 'Could not load source evidence.' },
});

export async function getWorkspaceFileEvidence(
  nonprofitId: string,
  fileId: string,
): Promise<EvidenceResult> {
  if (
    !nonprofitId.trim() ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(fileId)
  )
    return failure();
  try {
    const file = await api.supabase
      .from('workspace_files')
      .select('id, nonprofit_id, updated_at')
      .eq('id', fileId)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .maybeSingle();
    if (file.error) return failure();
    if (!file.data) return { data: null, error: null };
    if (file.data.id !== fileId || file.data.nonprofit_id !== nonprofitId) return failure();
    const extraction = await api.supabase
      .from('workspace_file_extractions')
      .select(
        'workspace_file_id, nonprofit_id, status, extraction_tier, extracted_text, truncated, derived, updated_at',
      )
      .eq('workspace_file_id', fileId)
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .maybeSingle();
    if (extraction.error) return failure();
    if (!extraction.data) return { data: null, error: null };
    if (
      extraction.data.workspace_file_id !== fileId ||
      extraction.data.nonprofit_id !== nonprofitId
    )
      return failure();
    return { data: parseFileEvidence(extraction.data, file.data.updated_at), error: null };
  } catch {
    return failure();
  }
}

interface FileEvidenceFact {
  fact: string;
  quote: string;
  reviewStatus: 'proposed';
  evidenceStatus: 'located' | 'ambiguous' | 'unlocated';
  locations: string[];
}

export interface FileEvidence {
  status: string;
  extractionTier: string | null;
  summary: string | null;
  sourceRevision: string | null;
  readAt: string | null;
  truncated: boolean;
  derivationTruncated: boolean;
  needsRefresh: boolean;
  facts: FileEvidenceFact[];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function revision(value: unknown): string | null {
  return typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value) ? value : null;
}

function locationLabel(value: unknown): string | null {
  const location = record(value);
  if (
    location.kind === 'pdf_page' &&
    Number.isSafeInteger(location.page) &&
    Number(location.page) > 0
  ) {
    return `Page ${location.page}`;
  }
  if (
    location.kind === 'spreadsheet_cell' &&
    typeof location.cell === 'string' &&
    /^[A-Z]{1,3}[1-9]\d{0,6}$/.test(location.cell)
  ) {
    const sheet = text(location.sheet) ?? text(location.sheetPath);
    return sheet ? `${sheet} · ${location.cell}` : null;
  }
  return null;
}

const normalized = (value: string) => value.replace(/\s+/g, ' ').trim();

export function parseFileEvidence(value: unknown, fileUpdatedAt?: string): FileEvidence | null {
  const row = record(value);
  const status = text(row.status);
  if (!status) return null;
  const derived = record(row.derived);
  const extraction = record(derived.extraction);
  const sourceRevision = revision(derived.sourceRevision);
  const source = normalized(text(row.extracted_text) ?? '');
  const facts: FileEvidenceFact[] = [];
  if (status === 'succeeded' && Array.isArray(derived.facts)) {
    for (const candidate of derived.facts.slice(0, 5)) {
      const item = record(candidate);
      const fact = text(item.fact);
      const quote = text(item.evidenceQuote);
      if (!fact || !quote || !source.includes(normalized(quote))) continue;
      const locations =
        sourceRevision &&
        revision(item.sourceRevision) === sourceRevision &&
        Array.isArray(item.sourceLocations)
          ? item.sourceLocations
              .map(locationLabel)
              .filter((label): label is string => label !== null)
          : [];
      facts.push({
        fact,
        quote,
        reviewStatus: 'proposed',
        evidenceStatus:
          locations.length === 0
            ? 'unlocated'
            : item.evidenceStatus === 'ambiguous'
              ? 'ambiguous'
              : 'located',
        locations,
      });
    }
  }
  const readAt = text(row.updated_at);
  return {
    status,
    extractionTier: text(row.extraction_tier),
    summary: null,
    sourceRevision,
    readAt,
    truncated: row.truncated === true || extraction.truncated === true,
    derivationTruncated: extraction.derivationTruncated === true,
    needsRefresh: Boolean(
      fileUpdatedAt && readAt && Date.parse(fileUpdatedAt) > Date.parse(readAt),
    ),
    facts,
  };
}
