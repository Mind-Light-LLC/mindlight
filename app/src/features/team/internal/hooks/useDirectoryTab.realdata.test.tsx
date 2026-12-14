/**
 * ONB-4 reproduction (Wave 1 detection, 2026-09-24). Not a fix.
 *
 * REAL SHAPE (prod 2026-09-24, excluding the smoke org): one real org's
 * nonprofit_team holds 2 ACTIVE rows and 35 rows with status = 'pending',
 * profile_id = NULL, roster_source = 'public_staff_page', invite_email = NULL,
 * full_name set, capabilities = {}. teamApi.list selects '*' with no status
 * filter, so all 37 rows reach this hook.
 *
 * WHAT THE CODE ASSUMES: useDirectoryTab keeps only status === 'active', so the
 * 35 roster rows never reach the Staff table. StaffRow's "Not invited" branch
 * (the one written for exactly these rows, see the staffColumns docblock about
 * "35 real staff") is unreachable from the directory, and the search at line 49
 * reads profiles.full_name only, which is NULL on every one of them.
 *
 * The nearest existing fixture, routingModel.test.ts line 42, models a roster
 * row as profile_id: null with status: 'active'. Prod never has that pair.
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@api', () => ({
  teamApi: { listVolunteers: vi.fn(async () => ({ data: [], error: null })) },
}));

import { useDirectoryTab } from './useDirectoryTab';

type TeamRow = {
  id: string;
  nonprofit_id: string;
  profile_id: string | null;
  role: string;
  status: string;
  roster_source: string | null;
  full_name: string | null;
  invite_email: string | null;
  job_title: string | null;
  department: string | null;
  capabilities: string[];
  operator_role: string | null;
  is_public: boolean;
  order_index: number;
  profiles: { full_name: string | null; avatar_url: string | null; email: string | null } | null;
};

/** One of the 35 public-staff-page roster rows, anonymised. */
const rosterRow = (i: number): TeamRow => ({
  id: `t-roster-${i}`,
  nonprofit_id: 'np-real',
  profile_id: null,
  role: i < 5 ? 'admin' : 'staff',
  status: 'pending',
  roster_source: 'public_staff_page',
  full_name: `Listed Person ${i}`,
  invite_email: null,
  job_title: 'Program Staff',
  department: null,
  capabilities: [],
  operator_role: null,
  is_public: true,
  order_index: 20 + i,
  profiles: null,
});

const activeAdmin: TeamRow = {
  id: 't-admin',
  nonprofit_id: 'np-real',
  profile_id: 'u-admin',
  role: 'admin',
  status: 'active',
  roster_source: null,
  full_name: null,
  invite_email: null,
  job_title: 'Executive Director',
  department: null,
  capabilities: [],
  operator_role: null,
  is_public: true,
  order_index: 999,
  profiles: { full_name: 'Admin Person', avatar_url: null, email: null },
};

describe('useDirectoryTab on the prod roster shape', () => {
  it('ONB-4: roster rows imported from the public staff page reach the Staff directory', () => {
    const team: TeamRow[] = [activeAdmin, ...Array.from({ length: 35 }, (_, i) => rosterRow(i))];
    // isDemoMode = true skips the volunteers fetch; the roster filter is what is under test.
    const { result } = renderHook(() => useDirectoryTab({ id: 'np-real' }, team, true));
    expect(result.current.staffMembers).toHaveLength(36);
  });

  it('keeps active teammates first even when roster rows sort earlier by order_index', () => {
    const team: TeamRow[] = [rosterRow(0), rosterRow(1), activeAdmin];
    const { result } = renderHook(() => useDirectoryTab({ id: 'np-real' }, team, true));
    expect(result.current.staffMembers.map((m: TeamRow) => m.id)).toEqual([
      't-admin',
      't-roster-0',
      't-roster-1',
    ]);
    // Roster entries have no account, so they are not counted as active teammates.
    expect(result.current.activeStaffCount).toBe(1);
  });

  it('finds a roster entry by the name on its team row (profiles is null)', () => {
    const team: TeamRow[] = [activeAdmin, rosterRow(7), rosterRow(12)];
    const { result } = renderHook(() => useDirectoryTab({ id: 'np-real' }, team, true));
    act(() => result.current.setSearchQuery('listed person 12'));
    expect(result.current.filteredStaff.map((m: TeamRow) => m.id)).toEqual(['t-roster-12']);
  });

  it('leaves out a pending row that already has a profile, and pending volunteers', () => {
    const invitedPending: TeamRow = { ...rosterRow(3), id: 't-invited', profile_id: 'u-9' };
    const rosterVolunteer: TeamRow = { ...rosterRow(4), id: 't-vol', role: 'volunteer' };
    const team: TeamRow[] = [activeAdmin, invitedPending, rosterVolunteer];
    const { result } = renderHook(() => useDirectoryTab({ id: 'np-real' }, team, true));
    expect(result.current.staffMembers.map((m: TeamRow) => m.id)).toEqual(['t-admin']);
  });
});
