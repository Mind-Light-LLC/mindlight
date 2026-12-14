import React, { useState } from 'react';
import { Clock } from 'lucide-react';
import type { TeamInvitation } from '@api';
import { useToast } from '@components/ui/Toast';
import { Card } from '@components/ui/Card';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { canInviteTeamRole } from '@lib/teamRoleTiers';
import { accentGlass } from '@styles/accentGlass';
import { borders, colors, radius } from '@styles/tokens';
import { teamApi } from '@api';

/** Indigo workspace accent shared across the Team glass surfaces (spec). */
const TEAM_ACCENT = 'var(--team-accent, #6366f1)';

/** Tint a #rrggbb token to an rgba string. */
const tint = (hex: string, alpha: number): string => {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return `rgba(99, 102, 241, ${alpha})`;
  const value = Number.parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${alpha})`;
};

const ROLE_LABELS: Record<string, string> = {
  founder: 'Founder',
  executive_director: 'Executive director',
  admin: 'Admin',
  director: 'Director',
  manager: 'Manager',
  staff: 'Staff',
  development_director: 'Development director',
  board_member: 'Board member',
};

export interface PendingStaffInvitesProps {
  invitations: TeamInvitation[];
  canManage: boolean;
  onRefresh: () => void;
}

export function PendingStaffInvites({
  invitations,
  canManage,
  onRefresh,
}: PendingStaffInvitesProps) {
  const { userRole, teamMemberCapabilities, isPlatformAdmin } = useWorkspace() as {
    userRole?: string;
    teamMemberCapabilities?: string[];
    isPlatformAdmin?: boolean;
  };
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const toast = useToast();

  const pending = invitations.filter((i) => i.status === 'pending');
  if (!canManage || pending.length === 0) return null;

  // The DB delete gate is per-role (can_manage_nonprofit_team_role); hide
  // Cancel where it would silently delete 0 rows.
  const canCancelInvite = (inviteRole?: string) =>
    Boolean(isPlatformAdmin) ||
    canInviteTeamRole(userRole, inviteRole ?? 'staff', teamMemberCapabilities ?? []);

  const surface: React.CSSProperties = {
    ...accentGlass(TEAM_ACCENT, 'surface'),
    color: colors.textPrimary,
  };

  const handleCancel = async (inviteId: string) => {
    setCancellingId(inviteId);
    try {
      await teamApi.cancelInvite(inviteId);
      toast.info('Invitation cancelled.');
      onRefresh();
    } catch {
      toast.error('Could not cancel invitation.');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <Card padding="md" style={surface}>
      <Card.Header
        title={
          <span
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.95rem' }}
          >
            <Clock size={18} color={colors.goldDark} aria-hidden />
            Pending invitations ({pending.length})
          </span>
        }
        subtitle="Staff who were emailed an invite but have not joined yet."
      />
      <Card.Body>
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
          }}
        >
          {pending.map((inv) => (
            <li
              key={inv.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1rem',
                padding: '0.75rem 1rem',
                background: colors.overlay3,
                borderRadius: radius.lg,
                border: borders.subtle,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: colors.textPrimary }}>
                  {inv.email}
                </div>
                <div
                  style={{ fontSize: '0.72rem', color: colors.textSecondary, marginTop: '0.2rem' }}
                >
                  {ROLE_LABELS[inv.role || ''] || inv.role || 'Staff'} · Sent{' '}
                  {inv.created_at ? new Date(inv.created_at).toLocaleDateString() : '—'}
                  {inv.expires_at
                    ? ` · Expires ${new Date(inv.expires_at).toLocaleDateString()}`
                    : ''}
                </div>
              </div>
              {/* Cancel keeps a destructive-red semantic (documented spec exception). */}
              {canCancelInvite(inv.role) && (
                <button
                  type="button"
                  onClick={() => handleCancel(inv.id)}
                  disabled={cancellingId === inv.id}
                  style={{
                    flexShrink: 0,
                    padding: '0.4rem 0.85rem',
                    borderRadius: radius.md,
                    border: `1px solid ${tint(colors.error, 0.35)}`,
                    background: colors.white,
                    color: colors.error,
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: cancellingId === inv.id ? 'wait' : 'pointer',
                  }}
                >
                  {cancellingId === inv.id ? '…' : 'Cancel'}
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card.Body>
    </Card>
  );
}
