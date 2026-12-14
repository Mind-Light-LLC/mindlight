import React, { useMemo } from 'react';
import { Shield } from 'lucide-react';
import { getAssignableDashboardTabs } from '@lib/workspaceDashboardAllowlist';
import { isDashboardLeadershipRole } from '@lib/nonprofitTeamRoles';
import { describeWorkspaceVisibilityForPeer } from '../orgMap/orgMapMemberPresentation';
import type { OrgMapMember } from '../orgMap/orgMapTypes';
import { WorkspaceSectionsAccessEditor } from '../access/WorkspaceSectionsAccessEditor';
import { useStaffWorkspaceSectionsAccess } from '../../hooks/useStaffWorkspaceSectionsAccess';

export interface EmployeeWorkspaceAccessSectionProps {
  member: OrgMapMember;
  canManageWorkspaceAccess: boolean;
  onRefresh: () => void;
}

export function EmployeeWorkspaceAccessSection({
  member,
  canManageWorkspaceAccess,
  onRefresh,
}: EmployeeWorkspaceAccessSectionProps) {
  const assignable = useMemo(() => getAssignableDashboardTabs(), []);
  const leadership = isDashboardLeadershipRole(member.role);
  const persistEnabled = canManageWorkspaceAccess && !leadership;

  const access = useStaffWorkspaceSectionsAccess({
    member,
    assignable,
    persistEnabled,
    onPersistSuccess: onRefresh,
  });

  return (
    <div
      style={{
        marginTop: '1.5rem',
        padding: '1.25rem',
        borderRadius: '16px',
        border: '1px solid rgba(15,23,42,0.08)',
        background: 'var(--ml-color-surface-card, #fff)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      <div
        style={{
          fontSize: '0.72rem',
          fontWeight: 700,
          color: 'var(--ml-color-text-muted, var(--ml-color-text-muted))',
        }}
      >
        Dashboard sidebar
      </div>
      <p
        style={{
          margin: 0,
          fontSize: '0.78rem',
          color: 'var(--ml-color-text-muted, var(--ml-color-text-muted))',
          lineHeight: 1.5,
        }}
      >
        Controls which workspace areas this teammate can open (same as Org live map).
      </p>

      {leadership ? (
        <div
          style={{
            display: 'flex',
            gap: '10px',
            alignItems: 'flex-start',
            fontSize: '0.82rem',
            color: 'var(--ml-color-warning)',
            background: 'var(--ml-glass-surface-bg)',
            borderRadius: '12px',
            padding: '10px 12px',
            border: '1px solid var(--ml-color-warning)',
          }}
        >
          <Shield size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          Leadership roles always keep full workspace navigation.
        </div>
      ) : null}

      {persistEnabled ? (
        <WorkspaceSectionsAccessEditor
          assignable={assignable}
          mode={access.mode}
          setMode={access.setMode}
          picked={access.picked}
          toggleTab={access.toggleTab}
          saving={access.saving}
          onSave={access.handleSaveAccess}
          readOnly={false}
        />
      ) : !leadership ? (
        <div style={{ fontSize: '0.82rem', color: 'var(--ml-color-text-muted)', lineHeight: 1.45 }}>
          {describeWorkspaceVisibilityForPeer(member, assignable)}
        </div>
      ) : null}

      {!persistEnabled && !leadership && !canManageWorkspaceAccess ? (
        <div
          style={{
            fontSize: '0.75rem',
            color: 'var(--ml-color-text-muted, #94a3b8)',
            lineHeight: 1.45,
          }}
        >
          Only workspace administrators can edit sections. Ask an admin on mindlight.studio if
          someone needs a new area.
        </div>
      ) : null}
    </div>
  );
}
