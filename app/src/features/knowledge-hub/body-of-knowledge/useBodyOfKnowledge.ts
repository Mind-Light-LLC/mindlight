import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getNonprofitById,
  intelligenceApi,
  missionLedger,
  queryDonationsSummary,
  queryPrograms,
  queryWorkspaceGrants,
} from '@api';
import { buildBokEntitySections, type BokEntitySection } from './bokEntities';
import { buildBokSections, type BokSection, type BokSectionsInput } from './bokSections';
import { buildOrgProfile, type OrgProfile, type OrgProfileSource } from './orgProfile';
import type { MemoryDocumentRow, MemoryEntry, TeamMember } from '../types';

export interface BodyOfKnowledgeModel {
  loading: boolean;
  error: string | null;
  sections: BokSection[];
  entitySections: BokEntitySection[];
  profile: OrgProfile;
  approvedEntries: MemoryEntry[];
  document: MemoryDocumentRow | null;
  documentLoading: boolean;
  documentError: string | null;
  reloadDocument: () => Promise<void>;
  reload: () => Promise<void>;
}

type Sources = Omit<BokSectionsInput, 'team'>;
const EMPTY_SOURCES: Sources = {
  mission: null,
  pillars: [],
  aspirations: [],
  programs: [],
  grants: [],
  donations: null,
  approvedEntries: [],
};

export function useBodyOfKnowledge({
  isOpen,
  nonprofitId,
  team,
}: {
  isOpen: boolean;
  nonprofitId: string | undefined;
  team: TeamMember[];
}): BodyOfKnowledgeModel {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<{
    nonprofitId: string;
    sources: Sources;
    org: OrgProfileSource | null;
  } | null>(null);
  const [documentState, setDocumentState] = useState<{
    nonprofitId: string;
    value: MemoryDocumentRow | null;
  } | null>(null);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [documentError, setDocumentError] = useState<string | null>(null);
  const loadSeq = useRef(0);
  const documentSeq = useRef(0);

  const reloadDocument = useCallback(async () => {
    if (!isOpen || !nonprofitId) return;
    const seq = ++documentSeq.current;
    setDocumentLoading(true);
    setDocumentError(null);
    setDocumentState(null);
    try {
      const result = await intelligenceApi.getMemoryDocument(nonprofitId);
      if (documentSeq.current !== seq) return;
      if (result.error) throw result.error;
      setDocumentState({ nonprofitId, value: (result.data ?? null) as MemoryDocumentRow | null });
    } catch {
      if (documentSeq.current === seq)
        setDocumentError('Could not load the About description. Try again.');
    } finally {
      if (documentSeq.current === seq) setDocumentLoading(false);
    }
  }, [isOpen, nonprofitId]);

  const reload = useCallback(async () => {
    if (!isOpen || !nonprofitId) return;
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    setRecords(null);
    try {
      const [mission, pillars, aspirations, programs, grants, donations, memories, org] =
        await Promise.all([
          missionLedger.getMission(nonprofitId),
          missionLedger.listPillars(nonprofitId),
          missionLedger.listAspirations(nonprofitId),
          queryPrograms(nonprofitId),
          queryWorkspaceGrants(nonprofitId),
          queryDonationsSummary(nonprofitId),
          intelligenceApi.listMemoryEntries(nonprofitId),
          getNonprofitById(nonprofitId),
        ]);
      if (loadSeq.current !== seq) return;
      const failures = [
        ['mission', mission.error],
        ['pillars', pillars.error],
        ['outcomes', aspirations.error],
        ['programs', programs.error],
        ['grants', grants.error],
        ['funding', donations.error],
        ['saved facts', memories.error],
      ].filter(([, failed]) => failed);
      if (failures.length) {
        setError(`Could not load ${failures.map(([name]) => name).join(', ')}. Try again.`);
        return;
      }
      setRecords({
        nonprofitId,
        org: org && typeof org === 'object' ? (org as OrgProfileSource) : null,
        sources: {
          mission: mission.data ?? null,
          pillars: pillars.data ?? [],
          aspirations: aspirations.data ?? [],
          programs: programs.data ?? [],
          grants: grants.data ?? [],
          donations: donations.data ?? null,
          approvedEntries: (memories.data ?? []) as MemoryEntry[],
        },
      });
    } catch {
      if (loadSeq.current === seq) setError('Could not load the organization record. Try again.');
    } finally {
      if (loadSeq.current === seq) setLoading(false);
    }
  }, [isOpen, nonprofitId]);

  useEffect(() => {
    if (isOpen && nonprofitId) {
      void reload();
      void reloadDocument();
    }
    return () => {
      loadSeq.current += 1;
      documentSeq.current += 1;
    };
  }, [isOpen, nonprofitId, reload, reloadDocument]);

  const current = isOpen && records?.nonprofitId === nonprofitId ? records : null;
  const sources = current?.sources ?? EMPTY_SOURCES;
  const sections = useMemo(() => buildBokSections({ ...sources, team }), [sources, team]);
  const entitySections = useMemo(
    () => buildBokEntitySections({ ...sources, team }),
    [sources, team],
  );
  const profile = useMemo(() => buildOrgProfile(current?.org ?? null), [current]);

  return {
    loading,
    error,
    sections,
    entitySections,
    profile,
    approvedEntries: sources.approvedEntries,
    document:
      isOpen && documentState?.nonprofitId === nonprofitId ? (documentState?.value ?? null) : null,
    documentLoading,
    documentError,
    reloadDocument,
    reload,
  };
}
