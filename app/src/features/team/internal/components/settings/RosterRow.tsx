import React, { useState } from 'react';
import { Lock, Shield, ChevronDown } from 'lucide-react';
import { teamApi } from '@api';
import { useToast } from '@components/ui/Toast';
import {
  ROLE_COLORS,
  canAssignTeamRole,
  canManageTeamMemberAccess,
  formatRoleLabel,
  getAssignableRoles,
  getProtectedRoleReason,
} from './constants';
import { RosterRowExpandedPanel } from './roster-row/RosterRowExpandedPanel';
import { RosterRowIdentity } from './roster-row/RosterRowIdentity';

export const RosterRow = ({ member, onRefresh, currentUserRole, currentUserId }) => {
  const toast = useToast();
  const [isExpanded, setIsExpanded] = useState(false);
  const [localCapabilities, setLocalCapabilities] = useState(member.capabilities || []);
  const [localRole, setLocalRole] = useState(member.role || 'staff');
  const [isSaving, setIsSaving] = useState(false);

  const isPending = member.status === 'pending';
  const name = member.profiles?.full_name || member.email || 'Unknown';
  const email = member.email || member.profiles?.email || '';

  // Security: Determine if the current user can edit this member
  const isSelf = member.profile_id === currentUserId;
  const canEdit = canManageTeamMemberAccess({
    actorRole: currentUserRole,
    targetRole: member.role,
    isSelf,
  });
  const isProtected = !canEdit && !isPending;
  const memberRoleColor = ROLE_COLORS[member.role] || '#888';
  const assignableRoles = getAssignableRoles(currentUserRole);
  const roleOptions = assignableRoles.some((role) => role.value === localRole)
    ? assignableRoles
    : [
        { value: localRole, label: formatRoleLabel(localRole), desc: 'Protected role' },
        ...assignableRoles,
      ];
  const canSaveRole = canAssignTeamRole(currentUserRole, localRole);

  const getProtectedReason = () =>
    getProtectedRoleReason({
      actorRole: currentUserRole,
      targetRole: member.role,
      isSelf,
    });

  // Handlers
  const handleToggleCap = (capId) => {
    if (!canEdit) return;
    setLocalCapabilities((prev) =>
      prev.includes(capId) ? prev.filter((id) => id !== capId) : [...prev, capId],
    );
  };

  const handleSave = async () => {
    if (!canEdit || !canSaveRole) return;
    try {
      setIsSaving(true);
      await teamApi.updateMember(member.id, {
        role: localRole,
        capabilities: localCapabilities,
      });
      toast.success('Member permissions updated successfully');
      onRefresh();
      setIsExpanded(false);
    } catch (err) {
      console.error('Failed to update inline settings:', err);
      toast.error('Failed to update member.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRowClick = () => {
    if (isPending) return;
    if (isProtected && !isExpanded) {
      // Show but in read-only/locked mode
      setIsExpanded(true);
      return;
    }
    setIsExpanded(!isExpanded);
  };

  return (
    <div
      style={{
        background: 'var(--ml-color-surface-card, #fff)',
        borderBottom: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
      }}
    >
      {/* List Item Row */}
      <div
        role="button"
        tabIndex={isPending ? -1 : 0}
        onClick={handleRowClick}
        onKeyDown={(e) => {
          if (!isPending && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            handleRowClick();
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '1.25rem 1.5rem',
          cursor: isPending ? 'default' : 'pointer',
          background: isExpanded
            ? isProtected
              ? 'rgba(231,76,60,0.02)'
              : 'rgba(52, 152, 219, 0.03)'
            : 'transparent',
          transition: 'background 0.2s',
        }}
        onMouseEnter={(e) => {
          if (!isPending && !isExpanded)
            e.currentTarget.style.background = 'var(--ml-color-bg-muted)';
        }}
        onMouseLeave={(e) => {
          if (!isPending && !isExpanded) e.currentTarget.style.background = 'transparent';
        }}
      >
        <RosterRowIdentity
          name={name}
          email={email}
          isPending={isPending}
          isProtected={isProtected}
          isSelf={isSelf}
          memberRoleColor={memberRoleColor}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
          {/* Tags preview */}
          {!isExpanded && !isPending && (
            <div
              style={{
                display: 'flex',
                gap: '0.4rem',
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                maxWidth: '250px',
              }}
            >
              {isProtected && (
                <span
                  style={{
                    fontSize: '0.65rem',
                    padding: '0.2rem 0.5rem',
                    background: 'rgba(231,76,60,0.06)',
                    color: 'var(--ml-color-text-muted, #999)',
                    borderRadius: '6px',
                    fontWeight: '600',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                >
                  <Lock size={9} /> Protected
                </span>
              )}
              {member.capabilities?.length > 0 ? (
                <span
                  style={{
                    fontSize: '0.7rem',
                    padding: '0.2rem 0.5rem',
                    background: 'var(--ml-glass-surface-bg)',
                    color: 'var(--ml-color-text-muted)',
                    borderRadius: '6px',
                    fontWeight: '600',
                  }}
                >
                  {member.capabilities.length} modules
                </span>
              ) : (
                <span style={{ fontSize: '0.7rem', color: '#ccc' }}>Standard access</span>
              )}
            </div>
          )}

          {/* Base Role Preview */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: `${memberRoleColor}10`,
              padding: '0.4rem 0.8rem',
              borderRadius: '6px',
              border: `1px solid ${memberRoleColor}20`,
            }}
          >
            <Shield size={14} color={memberRoleColor} />
            <span
              style={{
                fontSize: '0.8rem',
                fontWeight: '600',
                color: memberRoleColor,
                textTransform: 'capitalize',
              }}
            >
              {(member.role || 'Staff').replace(/_/g, ' ')}
            </span>
          </div>

          {!isPending && (
            <ChevronDown
              size={18}
              color={isProtected ? 'var(--ml-color-border-subtle)' : '#ccc'}
              style={{
                transform: isExpanded ? 'rotate(180deg)' : 'none',
                transition: 'transform 0.2s',
              }}
            />
          )}
        </div>
      </div>

      <RosterRowExpandedPanel
        member={member}
        isExpanded={isExpanded}
        isPending={isPending}
        isProtected={isProtected}
        getProtectedReason={getProtectedReason}
        localRole={localRole}
        setLocalRole={setLocalRole}
        roleOptions={roleOptions}
        localCapabilities={localCapabilities}
        setLocalCapabilities={setLocalCapabilities}
        handleToggleCap={handleToggleCap}
        canEdit={canEdit}
        canSaveRole={canSaveRole}
        isSaving={isSaving}
        handleSave={handleSave}
        setIsExpanded={setIsExpanded}
      />
    </div>
  );
};
