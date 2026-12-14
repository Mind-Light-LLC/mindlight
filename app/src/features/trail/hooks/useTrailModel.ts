import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  queryDonationsSummary,
  queryPrograms,
  queryWorkspaceGrants,
  type DonationsSummary,
  type StructuredGrant,
  type StructuredProgram,
  type StructuredQueryResult,
} from '@api';
import { buildLineage, buildTrailGraph, lineageNodeIds } from '../utils/trailGraph';
import type { TrailFilters, TrailGraph, TrailLaneId, TrailLineage } from '../types';

/**
 * Read-only Trail model hook.
 *
 * Loads the three Wave 0 aggregate reads (programs, workspace grants, donations
 * summary) through the `@api` barrel, then shapes them into the render graph via
 * the pure `buildTrailGraph`. Branches on the envelope `error` field (the query
 * functions never throw) and surfaces explicit loading / error / empty states.
 *
 * No writes, no PII: it calls only the read functions, which return aggregates.
 * It owns the view's interaction state (filters, hover, selection, follow mode)
 * but never mutates nonprofit data.
 */

/** Injectable reader so the colocated test never touches a live client. */
export interface TrailReader {
  queryPrograms: (id: string) => Promise<StructuredQueryResult<StructuredProgram[]>>;
  queryWorkspaceGrants: (id: string) => Promise<StructuredQueryResult<StructuredGrant[]>>;
  queryDonationsSummary: (id: string) => Promise<StructuredQueryResult<DonationsSummary>>;
}

const DEFAULT_READER: TrailReader = {
  queryPrograms,
  queryWorkspaceGrants,
  queryDonationsSummary,
};

const EMPTY_FILTERS: TrailFilters = {
  lane: null,
  programId: null,
  fromDate: null,
  toDate: null,
};

export interface UseTrailModelOptions {
  /** Override the read surface (tests inject fakes). Defaults to `@api`. */
  reader?: TrailReader;
  /** Per-lane node cap. Defaults to the shared constant. */
  cap?: number;
  /** Honor reduced motion: when true, follow-the-dollar renders instantly. */
  reducedMotion?: boolean;
}

export interface TrailModel {
  loading: boolean;
  error: Error | null;
  /** True when every lane is empty (no programs, grants, or money-in). */
  isEmpty: boolean;
  graph: TrailGraph;
  /** Programs available for the program filter dropdown (id + name only). */
  programOptions: { id: string; name: string }[];
  filters: TrailFilters;
  setLaneFilter: (lane: TrailLaneId | null) => void;
  setProgramFilter: (programId: string | null) => void;
  setDateWindow: (fromDate: string | null, toDate: string | null) => void;
  resetFilters: () => void;
  hoveredNodeId: string | null;
  setHoveredNodeId: (id: string | null) => void;
  selectedNodeId: string | null;
  selectNode: (id: string | null) => void;
  /** Node ids in the currently lifted lineage (hover or selection). */
  liftedNodeIds: Set<string>;
  /** Lineage for the selected node, for the detail rail. */
  selectedLineage: TrailLineage | null;
  followActive: boolean;
  toggleFollow: () => void;
  /** True when follow-the-dollar should animate (false under reduced motion). */
  followAnimates: boolean;
  reload: () => void;
  programs: StructuredProgram[];
  grants: StructuredGrant[];
  donations: DonationsSummary | null;
}

const EMPTY_GRAPH: TrailGraph = {
  lanes: [],
  threads: [],
  axisStart: null,
  axisEnd: null,
  mixedCurrency: false,
};

export function useTrailModel(nonprofitId: string, options: UseTrailModelOptions = {}): TrailModel {
  const reader = options.reader ?? DEFAULT_READER;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [programs, setPrograms] = useState<StructuredProgram[]>([]);
  const [grants, setGrants] = useState<StructuredGrant[]>([]);
  const [donations, setDonations] = useState<DonationsSummary | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [filters, setFilters] = useState<TrailFilters>(EMPTY_FILTERS);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [followActive, setFollowActive] = useState(false);

  // Avoid setting state after unmount when a slow read resolves late.
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    const trimmed = nonprofitId?.trim() ?? '';
    if (!trimmed) {
      setLoading(false);
      setPrograms([]);
      setGrants([]);
      setDonations(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    void Promise.all([
      reader.queryPrograms(trimmed),
      reader.queryWorkspaceGrants(trimmed),
      reader.queryDonationsSummary(trimmed),
    ]).then(([programsRes, grantsRes, donationsRes]) => {
      if (!aliveRef.current) return;
      const firstError = programsRes.error || grantsRes.error || donationsRes.error;
      setPrograms(programsRes.data ?? []);
      setGrants(grantsRes.data ?? []);
      setDonations(donationsRes.data ?? null);
      setError(firstError ?? null);
      setLoading(false);
    });
  }, [nonprofitId, reader, reloadToken]);

  const graph = useMemo(
    () => buildTrailGraph({ programs, grants, donations, filters, cap: options.cap }),
    [programs, grants, donations, filters, options.cap],
  );

  const programOptions = useMemo(
    () => programs.map((program) => ({ id: program.id, name: program.name })),
    [programs],
  );

  const isEmpty = useMemo(() => graph.lanes.every((lane) => lane.totalAvailable === 0), [graph]);

  // Hover takes precedence over selection for the lifted lineage.
  const activeLineageId = hoveredNodeId ?? selectedNodeId;
  const liftedNodeIds = useMemo(
    () => lineageNodeIds(graph, activeLineageId),
    [graph, activeLineageId],
  );
  const selectedLineage = useMemo(
    () => buildLineage(graph, selectedNodeId),
    [graph, selectedNodeId],
  );

  const setLaneFilter = useCallback((lane: TrailLaneId | null) => {
    setFilters((prev) => ({ ...prev, lane }));
  }, []);
  const setProgramFilter = useCallback((programId: string | null) => {
    setFilters((prev) => ({ ...prev, programId }));
  }, []);
  const setDateWindow = useCallback((fromDate: string | null, toDate: string | null) => {
    setFilters((prev) => ({ ...prev, fromDate, toDate }));
  }, []);
  const resetFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS);
    setSelectedNodeId(null);
    setFollowActive(false);
  }, []);

  const selectNode = useCallback((id: string | null) => {
    setSelectedNodeId(id);
  }, []);
  const toggleFollow = useCallback(() => {
    setFollowActive((prev) => !prev);
  }, []);
  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return {
    loading,
    error,
    isEmpty,
    graph: error ? EMPTY_GRAPH : graph,
    programOptions,
    filters,
    setLaneFilter,
    setProgramFilter,
    setDateWindow,
    resetFilters,
    hoveredNodeId,
    setHoveredNodeId,
    selectedNodeId,
    selectNode,
    liftedNodeIds,
    selectedLineage,
    followActive,
    toggleFollow,
    followAnimates: followActive && !options.reducedMotion,
    reload,
    programs,
    grants,
    donations,
  };
}
