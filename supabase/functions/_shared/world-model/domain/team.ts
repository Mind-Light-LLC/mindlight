/**
 * Team member entity — people associated with an organization.
 *
 * Unifies: crossPillarSnapshot team assignments, and the `nonprofit_team` table.
 */

import type { BaseEntity, EntityId } from './types.ts';

export type TeamMemberStatus = 'active' | 'inactive' | 'invited' | string;

export type TeamRole =
  'executive_director' | 'board_member' | 'staff' | 'volunteer' | 'contractor' | string;

/**
 * TeamMember — a person with a role in the organization.
 */
export type TeamMember = BaseEntity & {
  nonprofitId: EntityId;
  /** Program assignment (nullable — org-wide if null). */
  programId: EntityId | null;
  /** User account ID if they have platform access. */
  userId: EntityId | null;
  name: string;
  email: string | null;
  role: TeamRole;
  title: string | null;
  status: TeamMemberStatus;
};

/** Summary projection for context packs. */
export type TeamMemberSummary = Pick<TeamMember, 'id' | 'name' | 'role' | 'status'>;
