import type { LucideIcon } from 'lucide-react';
import type { AudienceRoleKey } from './positionPersonasData';
import { buildBoardProfile, buildFoundationsProfile } from './stakeholderBoardFoundations';
import { buildCorporateProfile } from './stakeholderCorporateProfile';
import {
  buildBeneficiariesProfile,
  buildDonorsVolunteersProfile,
} from './stakeholderCommunityProfiles';
import type { CommunityRoomSpec } from './workspaceGridTypes';

export interface StakeholderRailItem {
  id: string;
  label: string;
  accent: string;
  badge?: number;
  icon: LucideIcon;
}

export interface StakeholderWorkspaceProfile {
  orgName: string;
  orgLocation: string;
  railItems: ReadonlyArray<StakeholderRailItem>;
  moreItems: ReadonlyArray<StakeholderRailItem>;
  memoryTitle: string;
  memoryRows: ReadonlyArray<[string, string]>;
  rooms: ReadonlyArray<CommunityRoomSpec>;
}

let cachedProfiles: Partial<
  Record<Exclude<AudienceRoleKey, 'staff'>, StakeholderWorkspaceProfile>
> | null = null;

export function getStakeholderWorkspaceProfile(
  roleKey: Exclude<AudienceRoleKey, 'staff'>,
): StakeholderWorkspaceProfile {
  if (!cachedProfiles) {
    cachedProfiles = {
      board: buildBoardProfile(),
      foundations: buildFoundationsProfile(),
      corporate: buildCorporateProfile(),
      donors_volunteers: buildDonorsVolunteersProfile(),
      beneficiaries: buildBeneficiariesProfile(),
    };
  }
  return cachedProfiles[roleKey] as StakeholderWorkspaceProfile;
}
