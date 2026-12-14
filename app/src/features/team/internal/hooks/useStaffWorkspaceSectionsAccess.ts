import { useCallback, useEffect, useState } from 'react';
import type { AssignableDashboardTabMeta } from '@lib/workspaceDashboardAllowlist';
import { stripImplicitDashboardTabs } from '@lib/workspaceDashboardAllowlist';
import { isDashboardLeadershipRole } from '@lib/nonprofitTeamRoles';
import { teamApi } from '@api';
import { useToast } from '@components/ui/Toast';
import type { OrgMapMember } from '../components/orgMap/orgMapTypes';

export interface UseStaffWorkspaceSectionsAccessParams {
  member: OrgMapMember | null;
  assignable: AssignableDashboardTabMeta[];
  persistEnabled: boolean;
  onPersistSuccess: () => void;
}

export function useStaffWorkspaceSectionsAccess({
  member,
  assignable,
  persistEnabled,
  onPersistSuccess,
}: UseStaffWorkspaceSectionsAccessParams) {
  const toast = useToast();
  const [mode, setMode] = useState<'full' | 'custom'>('full');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!member) return;
    const lead = isDashboardLeadershipRole(member.role);
    if (lead) {
      setMode('full');
      setPicked(new Set(assignable.map((t) => t.id)));
      return;
    }
    if (member.dashboard_allowed_tabs == null) {
      setMode('full');
      setPicked(new Set(assignable.map((t) => t.id)));
    } else {
      setMode('custom');
      const stripped = stripImplicitDashboardTabs(member.dashboard_allowed_tabs || []);
      const base = new Set<string>(stripped.length ? stripped : ['phil']);
      setPicked(base);
    }
  }, [member, assignable]);

  const toggleTab = useCallback((id: string) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSaveAccess = useCallback(async () => {
    if (!member || !persistEnabled) return;
    setSaving(true);
    try {
      const payload =
        mode === 'full'
          ? { dashboard_allowed_tabs: null }
          : {
              dashboard_allowed_tabs:
                stripImplicitDashboardTabs([...picked]).length > 0
                  ? stripImplicitDashboardTabs([...picked])
                  : ['phil'],
            };
      const result = await teamApi.updateMember(member.id, payload);
      if (result.error) throw result.error;
      toast.success('Workspace access updated.');
      onPersistSuccess();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Could not save access.';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }, [member, persistEnabled, mode, picked, toast, onPersistSuccess]);

  return { mode, setMode, picked, toggleTab, saving, handleSaveAccess };
}
