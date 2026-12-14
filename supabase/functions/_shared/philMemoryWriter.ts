export interface MemoryWriterClient {
  from(table: 'phil_memory_entries'): {
    insert(row: Record<string, unknown>): {
      select(columns: 'id'): {
        single(): PromiseLike<{ data: { id: string } | null; error: unknown | null }>;
      };
    };
  };
}

export interface MemoryWriteError {
  code: string | null;
  message: string;
  details: string | null;
  hint: string | null;
}

export interface MemoryWriteResult {
  written: number;
  deduped: number;
  quotaRejected: number;
  failed: number;
  errors: MemoryWriteError[];
}

function writeError(error: unknown): MemoryWriteError {
  const fields =
    typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : {};
  const text = (key: string): string | null =>
    typeof fields[key] === 'string' ? (fields[key] as string) : null;
  return {
    code: text('code'),
    message:
      text('message') ?? (typeof error === 'string' ? error : 'Unknown memory write failure'),
    details: text('details'),
    hint: text('hint'),
  };
}

export async function writeMemoryRows(
  client: MemoryWriterClient,
  rows: Record<string, unknown>[],
): Promise<MemoryWriteResult> {
  const result: MemoryWriteResult = {
    written: 0,
    deduped: 0,
    quotaRejected: 0,
    failed: 0,
    errors: [],
  };
  for (const row of rows) {
    let error: MemoryWriteError;
    try {
      const response = await client.from('phil_memory_entries').insert(row).select('id').single();
      if (response.error === null && typeof response.data?.id === 'string' && response.data.id) {
        result.written += 1;
        continue;
      }
      error = writeError(
        response.error ?? {
          code: 'ACKNOWLEDGEMENT_MISSING',
          message: 'Memory insert returned no row id',
        },
      );
    } catch (caught) {
      error = writeError(caught);
    }
    if (
      error.code === '23505' &&
      error.message.includes('"idx_phil_memory_entries_fingerprint_live"')
    ) {
      result.deduped += 1;
      continue;
    }
    if (
      error.code === '23514' &&
      error.message === 'memory_quota_exceeded' &&
      error.hint === 'phil_memory_quota'
    ) {
      result.quotaRejected += 1;
    } else {
      result.failed += 1;
    }
    result.errors.push(error);
  }
  return result;
}
