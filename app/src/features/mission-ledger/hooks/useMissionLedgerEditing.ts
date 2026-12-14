import { useCallback, useState } from 'react';

import { missionLedger } from '@api';
import type {
  Aspiration,
  AspirationInsert,
  AspirationUpdate,
  Mission,
  MissionInsert,
  MissionUpdate,
  Pillar,
  PillarInsert,
  PillarUpdate,
  VoiceProfile,
  VoiceProfileInsert,
  VoiceProfileUpdate,
} from '@api';

/**
 * State + handlers for the Mission Ledger editing surface.
 *
 * The hook is intentionally thin: it owns "which section is open", per-section
 * busy + error flags, and the bridge to the API domain module. Field state
 * lives inside each editor component so that one section's pending changes
 * don't interfere with another's.
 *
 * The `onSaved` callback fires after a successful write so the parent can
 * refetch the snapshot. The hook does NOT manage the snapshot itself —
 * MissionLedgerView already owns rendering the snapshot data.
 */

export type LedgerSectionKey = 'mission' | 'pillars' | 'aspirations' | 'voice_profile';

export interface UseMissionLedgerEditingOptions {
  nonprofitId: string;
  /** Fired after any successful write so the caller can refresh state. */
  onSaved?: (section: LedgerSectionKey) => void | Promise<void>;
}

export interface UseMissionLedgerEditingState {
  openSection: LedgerSectionKey | null;
  busy: Record<LedgerSectionKey, boolean>;
  error: Record<LedgerSectionKey, string | null>;
}

export interface UseMissionLedgerEditing {
  state: UseMissionLedgerEditingState;
  toggleSection: (section: LedgerSectionKey) => void;
  closeAll: () => void;
  saveMission: (patch: MissionUpdate, existing: Mission | null) => Promise<Mission | null>;
  createPillar: (payload: Omit<PillarInsert, 'nonprofit_id'>) => Promise<Pillar | null>;
  updatePillar: (pillarId: string, patch: PillarUpdate) => Promise<Pillar | null>;
  archivePillar: (pillarId: string) => Promise<Pillar | null>;
  createAspiration: (payload: Omit<AspirationInsert, 'nonprofit_id'>) => Promise<Aspiration | null>;
  updateAspiration: (aspirationId: string, patch: AspirationUpdate) => Promise<Aspiration | null>;
  retireAspiration: (aspirationId: string) => Promise<Aspiration | null>;
  saveVoiceProfile: (
    patch: VoiceProfileUpdate,
    existing: VoiceProfile | null,
  ) => Promise<VoiceProfile | null>;
}

const EMPTY_BUSY: Record<LedgerSectionKey, boolean> = {
  mission: false,
  pillars: false,
  aspirations: false,
  voice_profile: false,
};

const EMPTY_ERROR: Record<LedgerSectionKey, string | null> = {
  mission: null,
  pillars: null,
  aspirations: null,
  voice_profile: null,
};

function buildErrorMessage(label: string, error: Error | null): string | null {
  if (!error) return null;
  return `${label}: ${error.message || 'Save failed. Please retry.'}`;
}

export function useMissionLedgerEditing(
  options: UseMissionLedgerEditingOptions,
): UseMissionLedgerEditing {
  const { nonprofitId, onSaved } = options;
  const [openSection, setOpenSection] = useState<LedgerSectionKey | null>(null);
  const [busy, setBusy] = useState<Record<LedgerSectionKey, boolean>>(EMPTY_BUSY);
  const [error, setError] = useState<Record<LedgerSectionKey, string | null>>(EMPTY_ERROR);

  const toggleSection = useCallback((section: LedgerSectionKey) => {
    setOpenSection((current) => (current === section ? null : section));
  }, []);

  const closeAll = useCallback(() => {
    setOpenSection(null);
    setError(EMPTY_ERROR);
  }, []);

  const runWrite = useCallback(
    async <T>(
      section: LedgerSectionKey,
      label: string,
      work: () => Promise<{ data: T | null; error: Error | null }>,
    ): Promise<T | null> => {
      setBusy((prev) => ({ ...prev, [section]: true }));
      setError((prev) => ({ ...prev, [section]: null }));
      try {
        const result = await work();
        if (result.error) {
          setError((prev) => ({ ...prev, [section]: buildErrorMessage(label, result.error) }));
          return null;
        }
        if (onSaved) await onSaved(section);
        return result.data;
      } catch (caught: unknown) {
        const errAsError = caught instanceof Error ? caught : new Error(String(caught));
        setError((prev) => ({ ...prev, [section]: buildErrorMessage(label, errAsError) }));
        return null;
      } finally {
        setBusy((prev) => ({ ...prev, [section]: false }));
      }
    },
    [onSaved],
  );

  const saveMission = useCallback(
    async (patch: MissionUpdate, existing: Mission | null): Promise<Mission | null> => {
      return runWrite('mission', 'Save mission', async () => {
        if (existing) {
          return missionLedger.updateMission(nonprofitId, patch);
        }
        const insert: Omit<MissionInsert, 'nonprofit_id'> = patch;
        return missionLedger.upsertMission(nonprofitId, insert);
      });
    },
    [nonprofitId, runWrite],
  );

  const createPillarHandler = useCallback(
    async (payload: Omit<PillarInsert, 'nonprofit_id'>): Promise<Pillar | null> => {
      return runWrite('pillars', 'Create pillar', () =>
        missionLedger.createPillar(nonprofitId, payload),
      );
    },
    [nonprofitId, runWrite],
  );

  const updatePillarHandler = useCallback(
    async (pillarId: string, patch: PillarUpdate): Promise<Pillar | null> => {
      return runWrite('pillars', 'Update pillar', () =>
        missionLedger.updatePillar(nonprofitId, pillarId, patch),
      );
    },
    [nonprofitId, runWrite],
  );

  const archivePillarHandler = useCallback(
    async (pillarId: string): Promise<Pillar | null> => {
      return runWrite('pillars', 'Archive pillar', () =>
        missionLedger.archivePillar(nonprofitId, pillarId),
      );
    },
    [nonprofitId, runWrite],
  );

  const createAspirationHandler = useCallback(
    async (payload: Omit<AspirationInsert, 'nonprofit_id'>): Promise<Aspiration | null> => {
      return runWrite('aspirations', 'Create aspiration', () =>
        missionLedger.createAspiration(nonprofitId, payload),
      );
    },
    [nonprofitId, runWrite],
  );

  const updateAspirationHandler = useCallback(
    async (aspirationId: string, patch: AspirationUpdate): Promise<Aspiration | null> => {
      return runWrite('aspirations', 'Update aspiration', () =>
        missionLedger.updateAspiration(nonprofitId, aspirationId, patch),
      );
    },
    [nonprofitId, runWrite],
  );

  const retireAspirationHandler = useCallback(
    async (aspirationId: string): Promise<Aspiration | null> => {
      return runWrite('aspirations', 'Retire aspiration', () =>
        missionLedger.retireAspiration(nonprofitId, aspirationId),
      );
    },
    [nonprofitId, runWrite],
  );

  const saveVoiceProfileHandler = useCallback(
    async (
      patch: VoiceProfileUpdate,
      existing: VoiceProfile | null,
    ): Promise<VoiceProfile | null> => {
      return runWrite('voice_profile', 'Save voice profile', async () => {
        if (existing) {
          return missionLedger.updateVoiceProfile(nonprofitId, patch);
        }
        const insert: Omit<VoiceProfileInsert, 'nonprofit_id'> = patch;
        return missionLedger.upsertVoiceProfile(nonprofitId, insert);
      });
    },
    [nonprofitId, runWrite],
  );

  return {
    state: { openSection, busy, error },
    toggleSection,
    closeAll,
    saveMission,
    createPillar: createPillarHandler,
    updatePillar: updatePillarHandler,
    archivePillar: archivePillarHandler,
    createAspiration: createAspirationHandler,
    updateAspiration: updateAspirationHandler,
    retireAspiration: retireAspirationHandler,
    saveVoiceProfile: saveVoiceProfileHandler,
  };
}
