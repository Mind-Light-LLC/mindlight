import { useState, useEffect } from 'react';
import { teamApi } from '@api';

interface RosterCandidate {
  status?: string | null;
  profile_id?: string | null;
}

/**
 * A roster entry: somebody the org lists (a public staff page import) who has
 * no account. It is pending with no profile. A pending row WITH a profile is
 * not one, and stays out of the directory as before.
 */
const isRosterEntry = (m: RosterCandidate): boolean => m.status === 'pending' && !m.profile_id;

export const useDirectoryTab = (activeNonprofit, team, isDemoMode) => {
  const [searchQuery, setSearchQuery] = useState('');
  // Which roster is open is no longer state here. It was a localStorage key
  // (`mindlight_team_directory_table`) under a second tab strip; since D1.5c
  // the two rosters are the `directory` and `volunteers` sub-tabs, addressed
  // by `?tab=team:<id>` like every other sub-tab.
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isTeamInviteOpen, setIsTeamInviteOpen] = useState(false);
  const [dbVolunteers, setDbVolunteers] = useState([]);

  useEffect(() => {
    if (!activeNonprofit?.id || isDemoMode) return;
    const fetchVols = async () => {
      try {
        const { data } = await teamApi.listVolunteers(activeNonprofit.id);
        if (data) setDbVolunteers(data);
      } catch (err) {
        console.error('Error fetching volunteers:', err);
      }
    };
    fetchVols();
  }, [activeNonprofit?.id, isDemoMode]);

  const isVolunteerRole = (role) => ['volunteer', 'intern'].includes(role);
  // Active teammates first, then roster entries (named on the team row, no
  // account yet), each group in the team's own order_index. Roster rows arrive
  // as status 'pending' with no profile_id: prod has 35 of them for one org,
  // imported from its public staff page. Keeping only 'active' hid all of them
  // and left StaffRow's "Not invited" state and its Invite action unreachable.
  const activeStaff = team.filter((m) => m.status === 'active' && !isVolunteerRole(m.role));
  const rosterStaff = team.filter((m) => isRosterEntry(m) && !isVolunteerRole(m.role));
  const staffMembers = [...activeStaff, ...rosterStaff];

  const backendVolunteers = isDemoMode
    ? []
    : dbVolunteers.map((v) => ({
        id: v.id,
        user_id: v.user_id,
        status: v.status,
        profiles: v.profiles || { full_name: v.email || 'Unknown', email: v.email },
        role: 'volunteer',
        joined_at: v.created_at,
        total_hours: 0,
        allowed_tabs: v.allowed_tabs || [],
      }));

  const localVolunteers = team.filter((m) => m.status === 'active' && isVolunteerRole(m.role));
  const volunteerMembers = [...localVolunteers, ...backendVolunteers];

  const filteredStaff = staffMembers.filter(
    (m) =>
      !searchQuery ||
      (m.profiles?.full_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      // A roster entry has no profile; its name lives on the team row.
      (m.full_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.job_title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.department || '').toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const filteredVolunteers = volunteerMembers.filter(
    (m) =>
      !searchQuery ||
      (m.profiles?.full_name || '').toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const handleVolunteerInviteOptimistic = (email) => {
    if (!isDemoMode && activeNonprofit) {
      setDbVolunteers((prev) => [
        {
          id: `temp-${Date.now()}`,
          user_id: null,
          email: email,
          status: 'pending',
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
  };

  return {
    searchQuery,
    setSearchQuery,
    isInviteOpen,
    setIsInviteOpen,
    isTeamInviteOpen,
    setIsTeamInviteOpen,
    staffMembers,
    /** Teammates with an account. staffMembers also carries roster entries. */
    activeStaffCount: activeStaff.length,
    volunteerMembers,
    filteredStaff,
    filteredVolunteers,
    handleVolunteerInviteOptimistic,
  };
};
