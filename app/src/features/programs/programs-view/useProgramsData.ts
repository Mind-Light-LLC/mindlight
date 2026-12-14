import { useCallback, useEffect, useRef, useState } from 'react';
import { api, campaignsApi, nonprofitLocationsApi, programsApi, teamApi } from '@api';
import { useToast } from '@components/ui/Toast';
import { DEMO_PROGRAMS } from './constants';
import { sanitizeProgramDescription } from '../utils/sanitizeProgramDescription';
import type { RosterMember } from '../utils/programStaff';

/**
 * Internal RAG-bootstrap records (e.g. "[Synthetic Profile] …", flagged "Do not
 * display in product") live in nonprofit_programs but must never surface in the
 * user-facing Programs views. Filter them out at the data layer so every tab is
 * clean. (Durable fix is server-side in manage-programs; this guards the client.)
 */
function isDisplayableProgram(p: { name?: unknown; description?: unknown }): boolean {
  const name = typeof p?.name === 'string' ? p.name.trim().toLowerCase() : '';
  const desc = typeof p?.description === 'string' ? p.description : '';
  if (name.startsWith('[synthetic profile]')) return false;
  if (/do not display in product/i.test(desc)) return false;
  return true;
}
/**
 * Drops the internal-only records, then strips the bootstrap marker off the
 * descriptions that survive. Both halves are needed: the marker sits in the
 * NAME on the corpus row (filtered) and in the DESCRIPTION on real programs
 * (cleaned), and only the first case was handled before.
 */
function filterVisiblePrograms<T extends { name?: unknown; description?: unknown }>(
  rows: T[] | null | undefined,
): T[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter(isDisplayableProgram).map((row) => {
    const cleaned = sanitizeProgramDescription(row.description);
    return cleaned === row.description ? row : { ...row, description: cleaned };
  });
}

interface UseProgramsDataParams {
  nonprofit?: { id?: string };
  showPremiumModuleExplainer: unknown;
  onRefresh?: (opts?: { background?: boolean }) => void;
  programActivitySignal: number;
  editingProgram: { id?: string } | null;
  setWizardOpen: (open: boolean) => void;
  setEditingProgram: (program: unknown) => void;
  setSeedProgram: (program: unknown) => void;
}

export function useProgramsData({
  nonprofit,
  showPremiumModuleExplainer,
  onRefresh,
  programActivitySignal,
  editingProgram,
  setWizardOpen,
  setEditingProgram,
  setSeedProgram,
}: UseProgramsDataParams) {
  const toast = useToast();
  const [mappedProgramIds, setMappedProgramIds] = useState<Set<string>>(() => new Set());
  const [roster, setRoster] = useState<RosterMember[]>([]);
  const prevProgramsSignalRef = useRef<number | null>(null);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const [programs, setPrograms] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  // Fetch failure, surfaced so the org views can render an error state with a
  // retry instead of falling through to "No programs yet".
  const [error, setError] = useState<string | null>(null);

  const reloadPrograms = useCallback(async () => {
    if (showPremiumModuleExplainer || !nonprofit?.id) return;
    try {
      const [programsRes, campaignsRes] = await Promise.all([
        programsApi.list(nonprofit.id),
        campaignsApi.listOrdered(nonprofit.id),
      ]);
      if (programsRes?.data?.programs)
        setPrograms(filterVisiblePrograms(programsRes.data.programs));
      if (campaignsRes?.data) setCampaigns(campaignsRes.data);
      setError(null);
    } catch (err) {
      console.error('Error reloading programs:', err);
      setError(err instanceof Error ? err.message : 'Could not load programs');
    }
  }, [nonprofit?.id, showPremiumModuleExplainer]);

  useEffect(() => {
    const prevSig = prevProgramsSignalRef.current;
    prevProgramsSignalRef.current = programActivitySignal;
    const programsSignalBumped = prevSig !== null && programActivitySignal > prevSig;

    const fetchPrograms = async () => {
      if (showPremiumModuleExplainer) {
        setPrograms(DEMO_PROGRAMS);
        setCampaigns([]);
        setLoading(false);
        return;
      }
      if (!nonprofit?.id) {
        setCampaigns([]);
        setLoading(false);
        return;
      }
      try {
        const [programsRes, campaignsRes] = await Promise.all([
          programsApi.list(nonprofit.id),
          campaignsApi.listOrdered(nonprofit.id),
        ]);

        if (programsRes?.data?.programs)
          setPrograms(filterVisiblePrograms(programsRes.data.programs));
        if (campaignsRes?.data) setCampaigns(campaignsRes.data);
        setError(null);
      } catch (err) {
        console.error('Error fetching programs:', err);
        // Fallback to direct query
        try {
          const [programsFallback, campaignsFallback] = await Promise.all([
            api.query('nonprofit_programs', (q) =>
              q
                .select('*')
                .eq('nonprofit_id', nonprofit.id)
                .order('created_at', { ascending: false }),
            ),
            campaignsApi.listOrdered(nonprofit.id),
          ]);

          if (programsFallback?.data) setPrograms(filterVisiblePrograms(programsFallback.data));
          if (campaignsFallback?.data) setCampaigns(campaignsFallback.data);
          setError(null);
        } catch (e) {
          console.error('Fallback query failed:', e);
          setError(e instanceof Error ? e.message : 'Could not load programs');
        }
      } finally {
        setLoading(false);
        if (programsSignalBumped && nonprofit?.id) {
          onRefreshRef.current?.({ background: true });
        }
      }
    };
    void fetchPrograms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonprofit?.id, showPremiumModuleExplainer, programActivitySignal]);

  /**
   * Which programs actually reach the Giving Map. A program's own `location` is
   * free text and is NOT what the map reads; the map reads `nonprofit_locations`
   * joined back by `linked_program_id`, and only rows that geocoded produce a
   * pin. Loaded separately so a locations failure costs the badge, never the
   * programs list.
   */
  useEffect(() => {
    const orgId = nonprofit?.id;
    if (!orgId || showPremiumModuleExplainer) {
      setMappedProgramIds(new Set());
      return undefined;
    }
    let cancelled = false;
    void nonprofitLocationsApi
      .list(orgId)
      .then(({ data, error: locError }) => {
        if (cancelled || locError) return;
        setMappedProgramIds(
          new Set(
            data
              .filter(
                (row) =>
                  Boolean(row.linked_program_id) &&
                  typeof row.latitude === 'number' &&
                  typeof row.longitude === 'number',
              )
              .map((row) => row.linked_program_id as string),
          ),
        );
      })
      .catch((err) => {
        console.error('Could not read program locations:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofit?.id, showPremiumModuleExplainer, programActivitySignal]);

  /**
   * The org's team, so an assigned id resolves to a person. `nonprofit_team`
   * carries no name, so the profile join is what makes the chip say "Dishant
   * Pujara" instead of an id. Loaded on its own: a roster failure costs the
   * names, never the programs list.
   */
  useEffect(() => {
    const orgId = nonprofit?.id;
    if (!orgId || showPremiumModuleExplainer) {
      setRoster([]);
      return undefined;
    }
    let cancelled = false;
    void Promise.resolve(teamApi.list(orgId))
      .then((res) => {
        if (cancelled) return;
        const rows = (res as { data?: RosterMember[] } | null)?.data;
        setRoster(Array.isArray(rows) ? rows : []);
      })
      .catch((err) => {
        console.error('Could not read the team roster:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofit?.id, showPremiumModuleExplainer, programActivitySignal]);

  const handleSave = async (formData) => {
    if (showPremiumModuleExplainer) {
      if (editingProgram) {
        setPrograms((prev) =>
          prev.map((p) => (p.id === editingProgram.id ? { ...p, ...formData } : p)),
        );
      } else {
        setPrograms((prev) => [{ ...formData, id: `demo-${Date.now()}` }, ...prev]);
      }
      setWizardOpen(false);
      setEditingProgram(null);
      setSeedProgram(null);
      return;
    }
    try {
      if (editingProgram) {
        const { data, error: saveError } = await programsApi.update(
          nonprofit.id,
          editingProgram.id,
          formData,
        );
        if (saveError) throw new Error(saveError.message || 'Could not update program');
        if (data?.program) {
          setPrograms((prev) => prev.map((p) => (p.id === editingProgram.id ? data.program : p)));
          onRefresh?.();
          toast.success(`Program "${formData.name}" updated`);
        }
      } else {
        const { data, error: createError } = await programsApi.create(nonprofit.id, formData);
        if (createError) throw new Error(createError.message || 'Could not create program');
        if (data?.program) {
          setPrograms((prev) => [data.program, ...prev]);
          onRefresh?.();
          toast.success(`Program "${formData.name}" created`);
        }
      }
    } catch (err) {
      // Surface the failure to the caller (the Blueprint sheet catches it,
      // shows its alert region, and keeps the draft) instead of swallowing it
      // and closing. The success path below still closes as before, so
      // broadcast and reload behavior is unchanged.
      console.error('Error saving program:', err);
      throw err;
    }
    setWizardOpen(false);
    setEditingProgram(null);
    setSeedProgram(null);
  };

  const handleDelete = async (program) => {
    if (showPremiumModuleExplainer) {
      setPrograms((prev) => prev.filter((p) => p.id !== program.id));
      return;
    }
    if (!nonprofit?.id) return;
    try {
      const res = await programsApi.delete(nonprofit.id, program.id);
      if (res?.error) {
        throw new Error(res.error.message || 'Could not delete program');
      }
      setPrograms((prev) => prev.filter((p) => p.id !== program.id));
      onRefresh?.();
      toast.success('Program deleted');
    } catch (err) {
      console.error('Error deleting program:', err);
      toast.error(err instanceof Error ? err.message : 'Could not delete program');
    }
  };

  const handleArchive = async (program) => {
    const nextStatus = program.status === 'paused' ? 'active' : 'paused';
    if (showPremiumModuleExplainer) {
      setPrograms((prev) =>
        prev.map((p) => (p.id === program.id ? { ...p, status: nextStatus } : p)),
      );
      return;
    }
    if (!nonprofit?.id) return;
    try {
      const res = await programsApi.update(nonprofit.id, program.id, { status: nextStatus });
      if (res?.error) {
        throw new Error(res.error.message || 'Could not update program status');
      }
      const updated = res?.data?.program ?? { ...program, status: nextStatus };
      setPrograms((prev) => prev.map((p) => (p.id === program.id ? updated : p)));
      onRefresh?.();
      const label = program.name ? `Program "${program.name}"` : 'Program';
      toast.success(`${label} ${nextStatus === 'paused' ? 'paused' : 'resumed'}`);
    } catch (err) {
      console.error('Error updating program status:', err);
      toast.error(err instanceof Error ? err.message : 'Could not update program status');
    }
  };

  return {
    programs,
    setPrograms,
    campaigns,
    mappedProgramIds,
    roster,
    loading,
    error,
    reloadPrograms,
    handleSave,
    handleDelete,
    handleArchive,
  };
}
