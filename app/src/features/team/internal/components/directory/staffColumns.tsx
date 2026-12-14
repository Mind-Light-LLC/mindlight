import React from 'react';
import { Shield } from 'lucide-react';
import { effectiveOperatorRole } from '@lib/operatorRole';
import type { DataListColumn } from '@components/ui/dataList';

/** Indigo workspace accent shared across the Team glass surfaces (spec). */
export const TEAM_ACCENT = 'var(--team-accent, #6366f1)';

/** Roster paginates once a team grows past this many rows, so no single page balloons. */
export const STAFF_PAGE_SIZE = 10;

/**
 * One directory row. A type alias rather than an interface so the
 * `Record<string, unknown>` the directory hook hands over casts to it in one
 * step; the modal on the other side takes the same loose record back.
 */
export type StaffMember = {
  id: string;
  role?: string;
  /**
   * The approval role RLS and the Edge gate enforce: one of the five
   * `nonprofit_team_operator_role_check` values, or NULL to derive from `role`.
   * `teamApi.list` selects `*`, so it is on every row; the type just names it.
   */
  operator_role?: string | null;
  status?: string;
  department?: string | null;
  joined_at?: string | null;
  phone?: string | null;
  phone_verified_at?: string | null;
  /**
   * NULL until the person accepts an invite. A row without it is a
   * roster entry, not a member: no account, no workspace access.
   */
  profile_id?: string | null;
  /** Carried on the row itself when there is no profile to read. */
  full_name?: string | null;
  invite_email?: string | null;
  roster_source?: string | null;
  dashboard_allowed_tabs?: string[] | null;
  profiles?: {
    full_name?: string | null;
    avatar_url?: string | null;
    email?: string | null;
    phone_verified_at?: string | null;
  } | null;
};

type StaffSortKey = 'name' | 'role' | 'may_approve' | 'imessage' | 'workspace' | 'admin';

/**
 * A roster member has no profile yet, so the name lives on the team row.
 * Reading only the profile is what rendered 35 real staff as "Unknown".
 */
const staffDisplayName = (m: StaffMember): string | null =>
  m.profiles?.full_name || m.full_name || null;

/**
 * What this staff member may approve in the workspace, derived from their
 * effective operator role and department scope.
 */
export function staffMayApproveLabel(m: StaffMember): string {
  if (!m.profile_id) return 'Not in workspace';
  const opRole = effectiveOperatorRole(m);
  const dept = m.department?.trim();
  if (opRole === 'owner') return 'Everything';
  if (opRole === 'admin') return 'All routed work';
  if (opRole === 'approver') return dept ? `${dept} approvals` : 'Routed approvals';
  if (opRole === 'operator') return dept ? `${dept} drafts only` : 'Drafts only';
  return 'Read only';
}

/**
 * Phil on iMessage verification state for a staff row. `teamApi` does not expose
 * other teammates' `profiles.phone_verified_at` unless included in the select, so
 * when that field is absent on an active member we report `'Not on file'` honestly.
 */
export function staffImessageStatus(m: StaffMember): {
  label: string;
  verified: boolean;
} {
  const verifiedAt = m.profiles?.phone_verified_at ?? m.phone_verified_at ?? null;
  if (verifiedAt) {
    return { label: 'Verified iPhone', verified: true };
  }
  if (!m.profile_id) {
    return { label: 'Not connected', verified: false };
  }
  return { label: 'Not on file', verified: false };
}

const BASE_COLUMNS: DataListColumn<StaffMember, StaffSortKey>[] = [
  { key: 'name', label: 'Name', sortValue: staffDisplayName },
  {
    key: 'role',
    label: 'Role',
    sortValue: (m) => (m.role || 'staff').replace(/_/g, ' '),
  },
  { key: 'may_approve', label: 'May approve', sortValue: staffMayApproveLabel },
  {
    key: 'imessage',
    label: 'Phil on iMessage',
    sortValue: (m) => staffImessageStatus(m).label,
  },
  // Workspace access is an action cell as often as a value, so it only labels.
  { key: 'workspace', label: 'Workspace' },
];

/** Owners see one more column; it labels only, the Yes chip being derived from the role. */
const ADMIN_COLUMN: DataListColumn<StaffMember, StaffSortKey> = {
  key: 'admin',
  label: (
    <>
      <Shield size={12} aria-hidden /> Admin
    </>
  ),
};

export function staffColumns(isOwner: boolean): DataListColumn<StaffMember, StaffSortKey>[] {
  return isOwner ? [...BASE_COLUMNS, ADMIN_COLUMN] : BASE_COLUMNS;
}

/** The row grid; the header strip renders on the same template so the two line up. */
export function staffGridColumns(isOwner: boolean): string {
  return (
    'minmax(200px,2fr) minmax(96px,1fr) minmax(140px,1.25fr) minmax(120px,1fr) minmax(88px,0.85fr)' +
    (isOwner ? ' minmax(64px,0.65fr)' : '')
  );
}
