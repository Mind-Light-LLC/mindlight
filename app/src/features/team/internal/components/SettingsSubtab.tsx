import React from 'react';
import { motion } from 'framer-motion';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { isDashboardLeadershipRole } from '@lib/nonprofitTeamRoles';

import { SecurityBanner } from './settings/SecurityBanner';
import { ToggleSwitch } from './settings/ToggleSwitch';
import { BulkInviteModal } from './settings/BulkInviteModal';
import { RosterRow } from './settings/RosterRow';
import { canManageTeamRoster } from './settings/constants';
import TeamSettingsGrid from './settings-subtab/TeamSettingsGrid';
import { useTeamSettings } from './settings-subtab/useTeamSettings';
import { PhilAutonomyPanel } from './settings-subtab/PhilAutonomyPanel';
import { PhilQualityReviewPanel } from './settings-subtab/PhilQualityReviewPanel';
import { PhilTrainingConsentPanel } from './settings-subtab/PhilTrainingConsentPanel';
import { PhilReversibilityTiers } from '@/features/phil';

void SecurityBanner;
void BulkInviteModal;
void RosterRow;
void canManageTeamRoster;
void PhilAutonomyPanel;
void PhilReversibilityTiers;

const SettingsSubtab = ({
  nonprofitId,
}: {
  nonprofitId?: unknown;
  team?: Array<Record<string, unknown>>;
  onRefresh?: (() => void) | null;
}) => {
  const orgId = typeof nonprofitId === 'string' ? nonprofitId : undefined;
  const { userRole } = useWorkspace() as { userRole?: unknown };
  const canEditPhilOrgSettings = isDashboardLeadershipRole(
    typeof userRole === 'string' ? userRole : null,
  );
  const { toggles, toggle, canPersist } = useTeamSettings(orgId);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{ maxWidth: '1000px', width: '100%', paddingBottom: '2rem' }}
    >
      <TeamSettingsGrid toggles={toggles} onToggle={toggle} disabled={!canPersist} />
      <PhilQualityReviewPanel nonprofitId={orgId} canEdit={canEditPhilOrgSettings} />
      <PhilTrainingConsentPanel nonprofitId={orgId} canEdit={canEditPhilOrgSettings} />
    </motion.div>
  );
};

export { ToggleSwitch };
export default SettingsSubtab;
