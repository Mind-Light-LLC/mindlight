import React from 'react';
import { AuditabilityActivityScene } from './AuditabilityActivityScene';
import { BenefitsRippleScene } from './BenefitsRippleScene';
import { GovernanceApprovalScene } from './GovernanceApprovalScene';
import { SecurityRefusalScene } from './SecurityRefusalScene';

export type CorePillarId = 'governance' | 'security' | 'auditability' | 'benefits';

export function CorePillarVisualStage({ activeId }: { activeId: CorePillarId }): JSX.Element {
  if (activeId === 'governance') {
    return <GovernanceApprovalScene />;
  }

  if (activeId === 'security') {
    return <SecurityRefusalScene />;
  }

  if (activeId === 'auditability') {
    return <AuditabilityActivityScene />;
  }

  return <BenefitsRippleScene />;
}
