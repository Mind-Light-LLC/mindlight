import React, { useState, type RefObject } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { AgentEditorialHero } from './AgentEditorialHero';
import { resolveGetStartedDestination, type GetStartedProfileShape } from './getStartedDestination';
import type { AudienceRoleKey } from './positionPersonasData';
import { SERVICE_SHOWCASE_STEPS } from './serviceShowcaseData';

export type FocusedDeviceMode = 'none' | 'laptop' | 'phone';

export interface DeviceStageHeroProps {
  reducedMotion: boolean;
  heroContentRef?: RefObject<HTMLDivElement | null>;
  selectedRole?: AudienceRoleKey | null;
  onSelectRole?: (role: AudienceRoleKey) => void;
}

export function DeviceStageHero({
  reducedMotion,
  heroContentRef,
  selectedRole,
  onSelectRole,
}: DeviceStageHeroProps): JSX.Element {
  const navigate = useNavigate();
  const { user } = useAuth() as { user: { id?: string } | null };
  const { profile, profileLoading } = useProfile() as {
    profile: GetStartedProfileShape | null;
    profileLoading: boolean;
  };

  const [internalRole, setInternalRole] = useState<AudienceRoleKey>('staff');

  const activeRole: AudienceRoleKey = selectedRole ?? internalRole;

  const handleSelectRole = (role: AudienceRoleKey) => {
    setInternalRole(role);
    onSelectRole?.(role);
  };

  const roleFilteredSteps = SERVICE_SHOWCASE_STEPS.filter((step) => step.roleKey === activeRole);
  const activeService = roleFilteredSteps[0] ?? SERVICE_SHOWCASE_STEPS[0];

  return (
    <section
      id="sec-hero"
      data-testid="device-stage-hero"
      style={{
        width: '100%',
        background: 'transparent',
        ['--service-rgb' as string]: activeService.accentRgb,
        ['--service-accent' as string]: activeService.accentHex,
      }}
    >
      <main id="sec-workspace-stage">
        <AgentEditorialHero
          heroContentRef={heroContentRef}
          activeRole={activeRole}
          activeServiceTitle={activeService.title}
          reducedMotion={reducedMotion}
          onSelectRole={handleSelectRole}
          onGetStarted={() =>
            navigate(
              resolveGetStartedDestination({
                userId: user?.id,
                profile,
                profileLoading,
                selectedRole: selectedRole ?? internalRole,
              }),
            )
          }
        />
      </main>
    </section>
  );
}
