import { useCallback, useEffect, useState } from 'react';
import {
  listMealConnectInventory,
  listRecordsForProgram,
  processMealConnectPickup,
  programFieldChannelsApi,
  removeRecord as removeSurfaceRecord,
  updateRecord as updateSurfaceRecord,
  type MealConnectPickupRow,
  type ProgramFieldChannel,
  type ProgramSurfaceRecord,
  type Sb1383CategoryKey,
} from '@api';
import type { ProgramsPageProgram } from '../../data/programsPageData';
import { inferProgramRoomKind } from './programOperatingRoomModel';

export function useProgramOperatingRoomData(args: {
  readonly nonprofitId?: string;
  readonly programs: readonly ProgramsPageProgram[];
  readonly activeProgram: ProgramsPageProgram;
}) {
  const { nonprofitId, programs, activeProgram } = args;
  const resolvedOrgId = nonprofitId ?? '';
  const [pantryRecords, setPantryRecords] = useState<ProgramSurfaceRecord[]>([]);
  const [programRecords, setProgramRecords] = useState<ProgramSurfaceRecord[]>([]);
  const [channels, setChannels] = useState<ProgramFieldChannel[]>([]);
  const [mealConnectPickups, setMealConnectPickups] = useState<MealConnectPickupRow[]>([]);
  const [mealConnectDonorSitesCount, setMealConnectDonorSitesCount] = useState(0);
  const [mealConnectError, setMealConnectError] = useState<string | null>(null);
  const [processingPickupId, setProcessingPickupId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setMealConnectError(null);
    try {
      const pantryPrograms = programs.filter((p) => inferProgramRoomKind(p.name) !== 'education');
      const targetIds = Array.from(new Set([activeProgram.id, ...pantryPrograms.map((p) => p.id)]));
      const [recordResults, channelResults, mcResult] = await Promise.all([
        Promise.all(targetIds.map((id) => listRecordsForProgram(id))),
        Promise.all(targetIds.map((id) => programFieldChannelsApi.list(id))),
        resolvedOrgId
          ? listMealConnectInventory(resolvedOrgId)
          : Promise.resolve({ pickups: [], donorSites: [], donorSitesCount: 0, error: null }),
      ]);

      const deduped = new Map<string, ProgramSurfaceRecord>();
      for (const r of recordResults) {
        if (r.error) continue;
        for (const row of r.data) {
          if (!deduped.has(row.id)) deduped.set(row.id, row);
        }
      }
      const sortedRecords = Array.from(deduped.values()).sort(
        (a, b) => Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? ''),
      );

      setPantryRecords(sortedRecords.filter((r) => r.module_type === 'inventory_catalog'));
      setProgramRecords(sortedRecords.filter((r) => r.program_id === activeProgram.id));
      setChannels(channelResults.flatMap((c) => (c.error ? [] : c.data)));
      setMealConnectPickups(mcResult.pickups);
      setMealConnectDonorSitesCount(mcResult.donorSitesCount);
      if (mcResult.error) setMealConnectError(mcResult.error.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load program records.');
    } finally {
      setLoading(false);
    }
  }, [activeProgram.id, programs, resolvedOrgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const confirmCount = useCallback(async (record: ProgramSurfaceRecord) => {
    const nextData = { ...record.data, confirmed: true, needs_confirmation: false };
    setPantryRecords((prev) =>
      prev.map((r) => (r.id === record.id ? { ...r, data: nextData } : r)),
    );
    await updateSurfaceRecord(record.id, { data: nextData });
  }, []);

  const adjustQuantity = useCallback(async (record: ProgramSurfaceRecord, nextQuantity: number) => {
    const nextData = { ...record.data, quantity: nextQuantity };
    setPantryRecords((prev) =>
      prev.map((r) => (r.id === record.id ? { ...r, data: nextData } : r)),
    );
    await updateSurfaceRecord(record.id, { data: nextData });
  }, []);

  const removeRecord = useCallback(async (record: ProgramSurfaceRecord) => {
    setPantryRecords((prev) => prev.filter((r) => r.id !== record.id));
    setProgramRecords((prev) => prev.filter((r) => r.id !== record.id));
    await removeSurfaceRecord(record.id);
  }, []);

  const processPickup = useCallback(
    async (input: {
      pickup: MealConnectPickupRow;
      receivedLb: number;
      sb1383Category: Sb1383CategoryKey;
      notes?: string;
    }): Promise<boolean> => {
      if (!resolvedOrgId) {
        setMealConnectError('Organization context is required to process pickups.');
        return false;
      }
      setProcessingPickupId(input.pickup.id);
      setMealConnectError(null);
      try {
        const res = await processMealConnectPickup({
          nonprofitId: resolvedOrgId,
          programId: activeProgram.id,
          pickup: input.pickup,
          receivedLb: input.receivedLb,
          sb1383Category: input.sb1383Category,
          notes: input.notes,
        });
        if (res.error) {
          setMealConnectError(res.error.message);
          return false;
        }
        const stopRec = res.stopRecord;
        const pantryRec = res.pantryRecord;
        if (pantryRec) {
          setPantryRecords((prev) => [pantryRec, ...prev]);
        }
        if (stopRec || pantryRec) {
          const additions = [stopRec, pantryRec].filter(
            (r): r is ProgramSurfaceRecord => r !== null,
          );
          setProgramRecords((prev) => [...additions, ...prev]);
        }
        return true;
      } catch (err) {
        setMealConnectError(err instanceof Error ? err.message : 'Could not process pickup.');
        return false;
      } finally {
        setProcessingPickupId(null);
      }
    },
    [activeProgram.id, resolvedOrgId],
  );

  return {
    pantryRecords,
    programRecords,
    channels,
    mealConnectPickups,
    mealConnectDonorSitesCount,
    mealConnectError,
    processingPickupId,
    loading,
    error,
    reload: load,
    confirmCount,
    adjustQuantity,
    removeRecord,
    processPickup,
  };
}
