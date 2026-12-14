import { useEffect, useState } from 'react';
import { grantsApi, programsApi, teamApi } from '@api';
import type { PhilIntakeFieldOptionsSourceV1 } from '../../types';

export type PhilIntakeSelectOption = { value: string; label: string };

const OPEN_GRANT_STATUSES = new Set([
  'researching',
  'drafting',
  'submitted',
  'pending',
  'reporting',
  'planned',
  'awarded',
]);

async function loadTeam(nonprofitId: string): Promise<PhilIntakeSelectOption[]> {
  const res = await teamApi.list(nonprofitId);
  const rows = (res.data || []) as Array<{
    profile_id?: string | null;
    profiles?: { full_name?: string | null } | null;
  }>;
  return rows
    .filter((r) => typeof r.profile_id === 'string' && r.profile_id.length > 0)
    .map((r) => ({
      value: r.profile_id as string,
      label: r.profiles?.full_name?.trim() || 'Team member',
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

async function loadPrograms(nonprofitId: string): Promise<PhilIntakeSelectOption[]> {
  try {
    const res = await programsApi.list(nonprofitId);
    const list = (res?.data?.programs || res?.data || []) as Array<Record<string, unknown>>;
    return (Array.isArray(list) ? list : [])
      .map((p) => ({
        value: typeof p.id === 'string' ? p.id : '',
        label:
          (typeof p.name === 'string' && p.name.trim()) ||
          (typeof p.title === 'string' && (p.title as string).trim()) ||
          'Untitled program',
      }))
      .filter((opt) => opt.value)
      .sort((a, b) => a.label.localeCompare(b.label));
  } catch {
    return [];
  }
}

async function loadOpenGrants(nonprofitId: string): Promise<PhilIntakeSelectOption[]> {
  try {
    const res = await grantsApi.list(nonprofitId);
    const list = (res?.data || []) as Array<Record<string, unknown>>;
    return (Array.isArray(list) ? list : [])
      .filter((g) => {
        const status = typeof g.status === 'string' ? g.status.toLowerCase() : '';
        return !status || OPEN_GRANT_STATUSES.has(status);
      })
      .map((g) => {
        const id = typeof g.id === 'string' ? g.id : '';
        const name =
          (typeof g.grant_name === 'string' && (g.grant_name as string).trim()) ||
          (typeof g.title === 'string' && (g.title as string).trim()) ||
          'Untitled grant';
        const funder =
          typeof g.funder_name === 'string' && (g.funder_name as string).trim()
            ? ` · ${(g.funder_name as string).trim()}`
            : '';
        return { value: id, label: `${name}${funder}` };
      })
      .filter((opt) => opt.value)
      .sort((a, b) => a.label.localeCompare(b.label));
  } catch {
    return [];
  }
}

export function usePhilIntakePickerOptions(
  nonprofitId: string | null | undefined,
  source: PhilIntakeFieldOptionsSourceV1 | null,
): { loading: boolean; options: PhilIntakeSelectOption[] } {
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState<PhilIntakeSelectOption[]>([]);

  useEffect(() => {
    if (!nonprofitId || !source) {
      setOptions([]);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);

    void (async () => {
      let next: PhilIntakeSelectOption[] = [];
      if (source === 'nonprofit_team_roster') {
        next = await loadTeam(nonprofitId);
      } else if (source === 'nonprofit_programs') {
        next = await loadPrograms(nonprofitId);
      } else if (source === 'nonprofit_open_grants') {
        next = await loadOpenGrants(nonprofitId);
      }
      if (cancelled) return;
      setOptions(next);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [nonprofitId, source]);

  return { loading, options };
}
