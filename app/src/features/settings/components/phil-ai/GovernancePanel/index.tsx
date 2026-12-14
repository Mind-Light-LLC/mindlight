import { motion } from 'framer-motion';
import React from 'react';

import { GovernanceHero } from './components/GovernanceHero';
import { GovernanceInsightsGrid } from './components/GovernanceInsightsGrid';
import { GovernanceLiveBanner } from './components/GovernanceLiveBanner';
import { GovernanceStatGrid } from './components/GovernanceStatGrid';
import { LiveMemoryMixPanel } from './components/LiveMemoryMixPanel';
import { useGovernancePanel, type TeamMember } from './hooks/useGovernancePanel';
import { SETTINGS_THEME as T } from '../../../shell';
import { PhilReversibilityTiers } from '@/features/phil';

export interface GovernancePanelProps {
  nonprofit?: Record<string, unknown> | null;
  team?: TeamMember[];
}

/**
 * Settings > Phil AI > Governance. Everything on this panel is a LIVE reading
 * of what Phil has done for this organization: usage, durable memory, the
 * approval queue, and recent runs.
 *
 * Until 2026-09-13 the panel also carried a workspace memory policy and a
 * per-staff capacity table. Both wrote to localStorage and were read by no
 * server path, so they governed nothing. They were removed rather than
 * disclaimed, because a control that does nothing misleads the administrator
 * who sets it. The enforced controls are in Settings > Team: the Phil
 * autonomy level and the Phil quality review opt-out. See the docblock in
 * `../governanceUtils.ts` for the record.
 */
export const GovernancePanel = ({ nonprofit = null, team = [] }: GovernancePanelProps) => {
  const {
    nonprofitId,
    orgLoading,
    refreshOrganization,
    isSignalsLoading,
    isRefreshing,
    error,
    snapshot,
    loadSignals,
    canEdit,
  } = useGovernancePanel({ nonprofit, team });

  if (!nonprofitId && orgLoading) {
    return (
      <div style={{ padding: '2rem 0', color: T.muted, fontSize: '0.9rem' }}>
        Loading organization context...
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}
    >
      <GovernanceHero canEdit={canEdit} />
      <PhilReversibilityTiers />
      <GovernanceLiveBanner
        error={error}
        isRefreshing={isRefreshing}
        refreshOrganization={refreshOrganization}
        onRefresh={() => loadSignals(true)}
      />
      <GovernanceStatGrid snapshot={snapshot} />
      <LiveMemoryMixPanel snapshot={snapshot} />
      <GovernanceInsightsGrid
        snapshot={snapshot}
        canEdit={canEdit}
        isSignalsLoading={isSignalsLoading}
      />
    </motion.div>
  );
};
