import type { RecordSetKey, WorkspacePack } from './packModel';

export type ListMappingTarget = { kind: 'existing'; recordSet: RecordSetKey } | { kind: 'new' };

export interface ListMapping {
  listKey: string;
  target: ListMappingTarget;
}

export interface StoreRestriction {
  reason: 'staff_shared_off';
}

/**
 * Proposes how a pack's lists map to existing organization record sets.
 * This is a proposal shown to the user for review and editing; nothing is persisted here.
 * If two lists suggest the same record set, only the first maps to it.
 */
export function proposeListMapping(
  pack: WorkspacePack,
  availableRecordSets: readonly RecordSetKey[],
): readonly ListMapping[] {
  const available = new Set<RecordSetKey>(availableRecordSets);
  const claimed = new Set<RecordSetKey>();

  return pack.lists.map((packList) => {
    const suggested = packList.suggestsRecordSet;
    if (suggested !== null && available.has(suggested) && !claimed.has(suggested)) {
      claimed.add(suggested);
      return { listKey: packList.key, target: { kind: 'existing', recordSet: suggested } };
    }
    return { listKey: packList.key, target: { kind: 'new' } };
  });
}
