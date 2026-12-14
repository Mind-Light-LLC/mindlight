/**
 * Which memory entries make a turn's bundle, and in what order: the retrieval order, the type
 * and kind priorities, the expiry check, and `buildMemoryBundle`. Split out of
 * `../philEnterprise.ts` to hold it under the Edge modularity cap.
 */

const MEMORY_RETRIEVAL_ORDER = [
  'procedural',
  'working',
  'short_term',
  'semantic',
  'org',
  'episodic',
] as const;

const MEMORY_TYPE_PRIORITY: Record<string, number> = {
  procedural: 0,
  working: 1,
  short_term: 2,
  semantic: 3,
  org: 4,
  episodic: 5,
};

const MEMORY_KIND_PRIORITY: Record<string, number> = {
  user_profile: 0,
  member_context: 1,
  org: 2,
  context_asset: 3,
  document_context: 4,
  semantic: 5,
};

const ACTIVE_MEMORY_STATUSES = new Set(['active', 'approved', 'candidate']);

const normalizeDate = (value: string | number | Date | null | undefined) =>
  value ? new Date(value).getTime() : 0;

export const isMemoryExpired = (entry: any) => {
  if (!entry?.expires_at) return false;
  return normalizeDate(entry.expires_at) <= Date.now();
};

const getMemoryKindPriority = (entry: any) => {
  const kind =
    entry?.structured_payload?.kind ||
    entry?.structured_payload?.memory_kind ||
    (entry?.memory_type === 'org' ? 'org' : 'semantic');
  return MEMORY_KIND_PRIORITY[kind] ?? 100;
};

const getMemoryEntryPriority = (entry: any) => {
  const base = MEMORY_TYPE_PRIORITY[entry?.memory_type] ?? 100;
  const kindPriority =
    entry?.memory_type === 'semantic' || entry?.memory_type === 'org'
      ? getMemoryKindPriority(entry)
      : 0;
  return base * 100 + kindPriority;
};

export const buildMemoryBundle = ({
  entries = [],
  assistantKey,
  taskId,
  maxPerType = 4,
}: {
  entries?: any[];
  assistantKey?: string | null;
  taskId?: string | null;
  maxPerType?: number;
}) => {
  const filtered = entries
    .filter((entry) => ACTIVE_MEMORY_STATUSES.has(entry.status))
    .filter((entry) => entry.status !== 'forgotten' && entry.status !== 'superseded')
    .filter((entry) => !isMemoryExpired(entry))
    .filter((entry) => {
      if (!assistantKey) return true;
      return !entry.assistant_key || entry.assistant_key === assistantKey;
    })
    .filter((entry) => {
      if (!taskId) return true;
      if (entry.memory_type !== 'working') return true;
      return !entry.task_id || entry.task_id === taskId;
    })
    .sort((a, b) => {
      const priorityDiff = getMemoryEntryPriority(a) - getMemoryEntryPriority(b);
      if (priorityDiff !== 0) return priorityDiff;

      if ((a.pinned ? 1 : 0) !== (b.pinned ? 1 : 0)) {
        return a.pinned ? -1 : 1;
      }

      if ((a.confidence ?? 0) !== (b.confidence ?? 0)) {
        return (b.confidence ?? 0) - (a.confidence ?? 0);
      }

      return (
        normalizeDate(b.updated_at || b.created_at) - normalizeDate(a.updated_at || a.created_at)
      );
    });

  const grouped = new Map<string, any[]>();
  filtered.forEach((entry) => {
    const bucket = grouped.get(entry.memory_type) || [];
    if (bucket.length < maxPerType) {
      bucket.push(entry);
      grouped.set(entry.memory_type, bucket);
    }
  });

  const entriesInOrder = MEMORY_RETRIEVAL_ORDER.flatMap(
    (memoryType) => grouped.get(memoryType) || [],
  );
  return {
    entries: entriesInOrder,
    trace: MEMORY_RETRIEVAL_ORDER.map((memoryType) => ({
      memoryType,
      count: grouped.get(memoryType)?.length || 0,
      ids: (grouped.get(memoryType) || []).map((entry) => entry.id),
    })),
    counts: entriesInOrder.reduce<Record<string, number>>((acc, entry) => {
      acc[entry.memory_type] = (acc[entry.memory_type] || 0) + 1;
      return acc;
    }, {}),
  };
};
