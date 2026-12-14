import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { TeamInvitation } from '@api';
import { Card } from '@components/ui/Card';
import { accentGlass } from '@styles/accentGlass';
import { colors } from '@styles/tokens';
import VolunteerInviteModal from './VolunteerInviteModal';
import TeamInviteModal from './TeamInviteModal';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { consumePhilUiActionHandoff, getPhilAccess, PHIL_UI_ACTION_EVENT } from '@features/phil';
import { useDirectoryTab } from '../hooks/useDirectoryTab';
import { openPhilTeamWorkspaceSetup } from '../../utils/openPhilTeamWorkspaceSetup';
import DirectoryToolbar from './directory/DirectoryToolbar';
import StaffTable from './directory/StaffTable';
import VolunteerTable from './directory/VolunteerTable';
import { PendingStaffInvites } from './PendingStaffInvites';

/** The two rosters this body can show; each is a Team sub-tab since D1.5c. */
export type DirectoryTable = 'staff' | 'volunteers';

export interface DirectorySubtabProps {
  activeNonprofit: { id?: string; name?: string | null };
  team: unknown[];
  isOwner: boolean;
  onRefresh: () => void;
  invitations?: TeamInvitation[];
  /**
   * Which roster to render. Owned by the Team sub-tab (`team:directory` is
   * Staff, `team:volunteers` is Volunteers), not by a strip inside this body:
   * until 2026-09-02 a LiquidTabs switcher here kept the choice in
   * localStorage, a fourth navigation layer with no address (D1.5c).
   */
  table?: DirectoryTable;
  /**
   * Asks the owner to open the Staff roster. Phil's `open_team_invite` action
   * lands on the staff invite, so it needs the staff sub-tab in view.
   */
  onShowStaff?: () => void;
}

interface DirectoryWorkspacePermissions {
  canInviteMembers?: boolean;
  canRemoveMembers?: boolean;
}

const DirectorySubtab = ({
  activeNonprofit,
  team,
  isOwner,
  onRefresh,
  invitations = [],
  table = 'staff',
  onShowStaff,
}: DirectorySubtabProps) => {
  const { isDemoMode, permissions } = useWorkspace() as {
    isDemoMode?: boolean;
    permissions?: DirectoryWorkspacePermissions;
  };
  const canInviteMembers = Boolean(permissions?.canInviteMembers);
  // Roster/workspace-access edits go through the STRICT member gate
  // (tier <= 1 only) so capability-granted inviters do not see them.
  const canManageRoster = Boolean(permissions?.canRemoveMembers);
  const emptyInvitePrefill = {
    email: '',
    role: 'staff',
    position: '',
  };
  const [invitePrefill, setInvitePrefill] = useState({
    ...emptyInvitePrefill,
  });
  const {
    searchQuery,
    setSearchQuery,
    isInviteOpen,
    setIsInviteOpen,
    isTeamInviteOpen,
    setIsTeamInviteOpen,
    staffMembers,
    activeStaffCount,
    volunteerMembers,
    filteredStaff,
    filteredVolunteers,
    handleVolunteerInviteOptimistic,
  } = useDirectoryTab(activeNonprofit, team, isDemoMode);

  // Governed Draft-with-Phil affordance. Gated on the existing Phil access matrix
  // entry for `team` (read + team-invite/member-task-assign at approve) and on the
  // viewer's invite permission. It reuses the existing `open-phil` roster handoff
  // (capability `team.members.manage`); it introduces no new action and no autonomy
  // change. The inbound `open_team_invite` seam below is untouched.
  const philTeamWrites = getPhilAccess('team').writes.length > 0;
  const canDraftWithPhil = philTeamWrites && canInviteMembers;

  const pendingInviteCount = useMemo(
    () =>
      invitations.filter((i) => String(i.status || 'pending').toLowerCase() === 'pending').length,
    [invitations],
  );

  const handleDraftWithPhil = useCallback(() => {
    openPhilTeamWorkspaceSetup('roster', {
      nonprofitName: activeNonprofit?.name ?? null,
      // Roster entries are listed in the table but have no account, so they
      // are not active teammates.
      activeTeammates: activeStaffCount,
      pendingInvites: pendingInviteCount,
      roleGaps: 0,
    });
  }, [activeNonprofit?.name, activeStaffCount, pendingInviteCount]);

  useEffect(() => {
    const openFromPhilAction = (action) => {
      if (action?.type !== 'open_team_invite') return;
      if (!canInviteMembers) return;
      onShowStaff?.();
      setInvitePrefill({
        email: typeof action.prefill?.email === 'string' ? action.prefill.email : '',
        role: typeof action.prefill?.role === 'string' ? action.prefill.role : 'staff',
        position:
          typeof action.prefill?.proposedPosition === 'string'
            ? action.prefill.proposedPosition
            : '',
      });
      setIsTeamInviteOpen(true);
    };

    const pendingAction = consumePhilUiActionHandoff(
      (action) => action.type === 'open_team_invite',
    );
    if (pendingAction) openFromPhilAction(pendingAction);

    const handlePhilUiAction = (event) => {
      openFromPhilAction(event.detail?.action);
    };

    window.addEventListener(PHIL_UI_ACTION_EVENT, handlePhilUiAction);
    return () => window.removeEventListener(PHIL_UI_ACTION_EVENT, handlePhilUiAction);
  }, [canInviteMembers, onShowStaff, setIsTeamInviteOpen]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      <PendingStaffInvites
        invitations={invitations}
        canManage={canInviteMembers}
        onRefresh={onRefresh}
      />

      <Card padding="md" style={accentGlass('var(--team-accent, #6366f1)', 'surface')}>
        <section
          data-testid="team-access-layer-card"
          aria-label="Principal role and access layer"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0.85rem',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: colors.textSecondary,
              }}
            >
              Admin and Staff Tier
            </div>
            <div
              style={{
                fontSize: '0.82rem',
                fontWeight: 700,
                marginTop: '0.2rem',
                color: colors.textPrimary,
              }}
            >
              {activeStaffCount} active · {pendingInviteCount} pending
            </div>
            <div style={{ fontSize: '0.72rem', color: colors.textSecondary, marginTop: '0.2rem' }}>
              Full record governance, approval routing, and named sign-off for staged writes.
            </div>
          </div>

          <div>
            <div
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: colors.textSecondary,
              }}
            >
              Volunteer Access Layer
            </div>
            <div
              style={{
                fontSize: '0.82rem',
                fontWeight: 700,
                marginTop: '0.2rem',
                color: colors.textPrimary,
              }}
            >
              {volunteerMembers.length} enrolled volunteers
            </div>
            <div style={{ fontSize: '0.72rem', color: colors.textSecondary, marginTop: '0.2rem' }}>
              Scoped to shifts, hours, and field intake cards. Donor and bank records stay blocked.
            </div>
          </div>

          <div>
            <div
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: colors.textSecondary,
              }}
            >
              Donor Portal Layer
            </div>
            <div
              style={{
                fontSize: '0.82rem',
                fontWeight: 700,
                marginTop: '0.2rem',
                color: colors.textPrimary,
              }}
            >
              Verified impact and tax receipts
            </div>
            <div style={{ fontSize: '0.72rem', color: colors.textSecondary, marginTop: '0.2rem' }}>
              Donors view Phil-cited program progress on their own gifts in /giving or via iMessage.
            </div>
          </div>
        </section>
      </Card>

      <DirectoryToolbar
        staffCount={staffMembers.length}
        volunteerCount={volunteerMembers.length}
        table={table}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        canInviteMembers={canInviteMembers}
        setIsTeamInviteOpen={setIsTeamInviteOpen}
        setIsInviteOpen={setIsInviteOpen}
        onDraftWithPhil={canDraftWithPhil ? handleDraftWithPhil : undefined}
      />

      {table === 'staff' && (
        <StaffTable
          filteredStaff={filteredStaff}
          isOwner={isOwner}
          canManageWorkspaceAccess={canManageRoster}
          searchQuery={searchQuery}
          onRefresh={onRefresh}
          onInvite={(member) => {
            // A roster row already knows the person and the seat. Carry both
            // into the invite so an admin confirms rather than retypes. The
            // email is blank unless the org supplied one: a public staff page
            // gives a name and a title, never permission to email somebody.
            const m = member as {
              full_name?: string | null;
              job_title?: string | null;
              invite_email?: string | null;
              role?: string | null;
            };
            setInvitePrefill({
              ...emptyInvitePrefill,
              email: m.invite_email || '',
              role: m.role || emptyInvitePrefill.role,
              position: m.job_title || '',
            });
            setIsTeamInviteOpen(true);
          }}
        />
      )}
      {table === 'volunteers' && (
        <VolunteerTable filteredVolunteers={filteredVolunteers} searchQuery={searchQuery} />
      )}

      <VolunteerInviteModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        nonprofitId={activeNonprofit?.id}
        onInviteSent={(email) => {
          if (!isDemoMode) onRefresh?.();
          setIsInviteOpen(false);
          handleVolunteerInviteOptimistic(email);
        }}
      />

      <TeamInviteModal
        isOpen={isTeamInviteOpen}
        onClose={() => {
          setIsTeamInviteOpen(false);
          setInvitePrefill(emptyInvitePrefill);
        }}
        nonprofitId={activeNonprofit?.id}
        initialEmail={invitePrefill.email}
        initialRole={invitePrefill.role}
        initialPosition={invitePrefill.position}
        onInviteSent={() => {
          if (!isDemoMode) onRefresh?.();
        }}
      />
    </motion.div>
  );
};

export default DirectorySubtab;
