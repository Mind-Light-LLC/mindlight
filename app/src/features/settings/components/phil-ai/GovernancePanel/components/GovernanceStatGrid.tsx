import { Brain, Cpu, Layers3, Users } from 'lucide-react';

import type { GovernanceSnapshot } from '../hooks/useGovernancePanel';
import { formatCompactNumber } from '../governancePanel.formatters';
import { StatCard } from './StatCard';

export interface GovernanceStatGridProps {
  snapshot: GovernanceSnapshot;
}

export const GovernanceStatGrid = ({ snapshot }: GovernanceStatGridProps) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
      gap: '1rem',
    }}
  >
    <StatCard
      icon={Cpu}
      label="Workspace Pool"
      value={formatCompactNumber(snapshot.workspace.totalRequestsAllTime)}
      detail={`${snapshot.workspace.teamSize || 0} teammates in this nonprofit, ${snapshot.workspace.totalGrantWrites} total grant-writing runs tracked.`}
      accent="#2563EB"
    />
    <StatCard
      icon={Brain}
      label="Candidate Memory"
      value={formatCompactNumber(snapshot.memory.candidateCount)}
      detail={`${snapshot.memory.approvedCount} approved memories are already ready for retrieval.`}
      accent="#B78B00"
    />
    <StatCard
      icon={Layers3}
      label="Approval Queue"
      value={formatCompactNumber(snapshot.queue.pendingCount)}
      detail={`${snapshot.queue.executingCount} executing now, ${snapshot.queue.rejectedCount} rejected recently.`}
      accent="#7C3AED"
    />
    <StatCard
      icon={Users}
      label="Active Operators"
      value={formatCompactNumber(snapshot.workspace.activeOperators)}
      detail={`${snapshot.activity.recentRunCount} Phil runs in the last ${snapshot.activity.recentWindowDays} days.`}
      accent="#16A34A"
    />
  </div>
);
