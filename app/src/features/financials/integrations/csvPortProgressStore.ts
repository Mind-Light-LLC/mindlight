import type { ConnectorCustodyMode } from '@api/domains/integrations';

export interface CsvPortProgressEvent {
  provider: string;
  providerName: string;
  status: 'running' | 'completed' | 'validated_preview_only' | 'failed';
  rowsProcessed: number;
  totalRows: number;
  sliceIndex: number;
  totalSlices: number;
  quarantinedCount: number;
  persisted?: boolean;
  persistedRowCount?: number;
  custody?: ConnectorCustodyMode;
  syncRunId?: string | null;
  errorMessage?: string | null;
}

type CsvPortProgressListener = (
  latest: CsvPortProgressEvent | null,
  all: Record<string, CsvPortProgressEvent>,
) => void;

const store = new Map<string, CsvPortProgressEvent>();
const listeners = new Set<CsvPortProgressListener>();
const snapAll = (): Record<string, CsvPortProgressEvent> => Object.fromEntries(store.entries());
const notify = (latest: CsvPortProgressEvent | null) => {
  const all = snapAll();
  for (const fn of listeners) fn(latest, all);
};

export function publishCsvPortProgress(event: CsvPortProgressEvent): void {
  const normalized: CsvPortProgressEvent = {
    ...event,
    provider: event.provider.trim().toLowerCase(),
  };
  store.set(normalized.provider, normalized);
  notify(normalized);
}

export const getCsvPortProgress = (provider: string): CsvPortProgressEvent | null =>
  store.get(provider.trim().toLowerCase()) ?? null;

export const getAllCsvPortProgress = (): Record<string, CsvPortProgressEvent> => snapAll();

export function clearCsvPortProgress(provider?: string): void {
  if (provider) store.delete(provider.trim().toLowerCase());
  else store.clear();
  notify(null);
}

export function subscribeCsvPortProgress(listener: CsvPortProgressListener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
