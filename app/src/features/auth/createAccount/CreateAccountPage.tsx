import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { LoadingState } from '@components/ui/LoadingState';
import { useAuth, useAuthSession } from '@contexts/AuthContext';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { trackEvent } from '@lib/monitoring';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import AuthSystemDisconnectedScreen from '../shared/AuthSystemDisconnectedScreen';
import ExistingWorkspacesHub from './ExistingWorkspacesHub';
import FastStakeholderOnboardingStep from './FastStakeholderOnboardingStep';
import OnboardingStepHeader, {
  OnboardingFooter,
  getOnboardingStepCopy,
  type OnboardingStepKey,
} from './OnboardingStepHeader';
import OrgVerificationStep, { type OrgVerificationPayload } from './OrgVerificationStep';
import RelationshipQuestion from './RelationshipQuestion';
import { StakeholderSignInCard } from './StakeholderSignInPanel';
import WorkspaceOpeningScreen from './WorkspaceOpeningScreen';
import {
  ROLE_DOOR_DESCRIPTORS,
  buildCreateAccountSearchString,
  hasExplicitDoor,
  isFastOnboardingStakeholderDoor,
  parseCreateAccountSearch,
  type RoleDoorKind,
} from './accountTypeDoor';
import { useRecordGoogleSignupAssent } from './googleAssent';
import { isOrgVerificationDoor } from './orgVerificationConfig';
import { parseParticipationPreset } from './participationPreset';
import type { RelationshipChoice } from './relationshipChoices';
import { useFreshWorkspaceReset } from './useFreshWorkspaceReset';
import styles from './createAccountDoors.module.css';

interface OpeningWorkspaceState {
  workspaceName: string;
  roleLabel: string;
  destination: string;
  state?: Record<string, unknown>;
}

const OPENING_TRANSITION_MS = 1100;

const CreateAccountPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const wantsFreshWorkspaceSignup = searchParams.get('newWorkspace') === '1';

  const resolution = parseCreateAccountSearch(searchParams);
  const [selectedDoor, setSelectedDoor] = useState<RoleDoorKind>(resolution.door);
  const participationPreset = parseParticipationPreset(searchParams.get('as'));
  const [verifiedUserId, setVerifiedUserId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [showAddWorkspaceForm, setShowAddWorkspaceForm] = useState(false);
  const [openingWorkspace, setOpeningWorkspace] = useState<OpeningWorkspaceState | null>(null);

  useEffect(() => {
    setSelectedDoor(resolution.door);
  }, [resolution.door]);

  useEffect(() => {
    if (!openingWorkspace) return undefined;
    const timer = window.setTimeout(() => {
      navigate(openingWorkspace.destination, {
        replace: true,
        state: openingWorkspace.state,
      });
    }, OPENING_TRANSITION_MS);
    return () => window.clearTimeout(timer);
  }, [openingWorkspace, navigate]);

  const landingPick =
    ((location.state as { landingPick?: FederatedNonprofit } | null)?.landingPick as
      FederatedNonprofit | undefined) ?? null;

  const {
    user,
    signOut,
    loading: authSessionLoading,
  } = useAuth() as {
    user: { id?: string; email?: string | null } | null;
    loading: boolean;
    signOut: (opts?: { redirectTo?: string | null }) => Promise<{ error?: unknown } | undefined>;
  };

  const { memberships, switchPrincipal } = useStakeholderPrincipal();
  const resetToFreshSignup = useCallback(
    () => navigate('/create-account', { replace: true }),
    [navigate],
  );
  const preparingFreshWorkspaceSignup = useFreshWorkspaceReset({
    enabled: wantsFreshWorkspaceSignup,
    authSessionLoading,
    userId: user?.id,
    signOut,
    onResetComplete: resetToFreshSignup,
  });

  const { authProviderActive } = useAuthSession() as { authProviderActive?: boolean };

  const devPreviewSignedIn =
    import.meta.env.DEV && searchParams.get('previewStep') === 'workspace'
      ? 'dev-preview-user'
      : null;
  const signedInUserId = user?.id?.trim() || verifiedUserId || devPreviewSignedIn;
  useRecordGoogleSignupAssent(signedInUserId);
  const explicitDoor = hasExplicitDoor(searchParams) || landingPick !== null;

  useEffect(() => {
    trackEvent('create_account_door_viewed', {
      door: selectedDoor,
      hasInvite: resolution.acceptsInviteToken,
    });
  }, [selectedDoor, resolution.acceptsInviteToken]);

  if (authProviderActive === false) {
    return <AuthSystemDisconnectedScreen />;
  }

  if (preparingFreshWorkspaceSignup) {
    return (
      <LoadingState
        variant="spinner"
        size="md"
        fullscreen
        label="Preparing a fresh workspace signup..."
      />
    );
  }

  if (openingWorkspace) {
    return (
      <WorkspaceOpeningScreen
        workspaceName={openingWorkspace.workspaceName}
        roleLabel={openingWorkspace.roleLabel}
      />
    );
  }

  // Hold while session hydrates so Google OAuth returns do not flash an earlier step.
  if (authSessionLoading && !signedInUserId) {
    return <LoadingState variant="spinner" size="md" fullscreen label="Checking your session..." />;
  }

  const handleChooseRelationship = (choice: RelationshipChoice) => {
    setSelectedDoor(choice.door);
    const nextParams = new URLSearchParams(
      buildCreateAccountSearchString({
        door: choice.door,
        inviteToken: resolution.sanitizedInviteToken,
        participation: choice.participation,
      }).slice(1),
    );
    if (devPreviewSignedIn) nextParams.set('previewStep', 'workspace');
    setSearchParams(nextParams);
    setShowAddWorkspaceForm(true);
    trackEvent('create_account_relationship_chosen', {
      relationship: choice.key,
      door: choice.door,
    });
  };

  const handleChangeRole = () => {
    const nextParams = new URLSearchParams();
    if (resolution.sanitizedInviteToken) nextParams.set('invite', resolution.sanitizedInviteToken);
    setSearchParams(nextParams);
  };

  const handleSwitchAccount = () => {
    setSigningOut(true);
    setVerifiedUserId(null);
    void signOut({ redirectTo: null }).finally(() => setSigningOut(false));
  };

  const handleOpenExistingMembership = async (membershipId: string) => {
    const ok = await switchPrincipal(membershipId);
    if (!ok) {
      throw new Error('Could not switch to that workspace. Try again.');
    }
    const target = memberships.find((m) => m.id === membershipId);
    setOpeningWorkspace({
      workspaceName: target?.principal?.displayName?.trim() || 'your workspace',
      roleLabel: target?.roleTier ?? 'Member',
      destination: '/dashboard',
    });
  };

  const handleOpenVerifiedOrg = (payload: OrgVerificationPayload) => {
    setOpeningWorkspace({
      workspaceName: payload.organizationName,
      roleLabel: `${payload.position} · ${ROLE_DOOR_DESCRIPTORS[payload.door].label}`,
      destination: payload.destination,
      state: { verifiedOrganization: payload },
    });
  };

  const hasExistingMemberships = Boolean(signedInUserId) && memberships.length > 0;
  const currentStep: OnboardingStepKey = !explicitDoor
    ? hasExistingMemberships && !showAddWorkspaceForm
      ? 'workspace'
      : 'role'
    : !signedInUserId
      ? 'signin'
      : 'workspace';

  const descriptor = ROLE_DOOR_DESCRIPTORS[selectedDoor];

  const renderWorkspaceSetup = () => {
    if (isOrgVerificationDoor(selectedDoor)) {
      return (
        <OrgVerificationStep
          door={selectedDoor}
          userId={signedInUserId!}
          initialPick={landingPick}
          initialInviteToken={resolution.sanitizedInviteToken}
          onBack={handleChangeRole}
          onOpenWorkspace={handleOpenVerifiedOrg}
        />
      );
    }

    if (isFastOnboardingStakeholderDoor(selectedDoor)) {
      return (
        <FastStakeholderOnboardingStep
          door={selectedDoor}
          userId={signedInUserId!}
          initialInviteToken={resolution.sanitizedInviteToken}
          initialParticipation={participationPreset}
          onProvisioned={(landingPath) =>
            setOpeningWorkspace({
              workspaceName: descriptor.label,
              roleLabel: descriptor.label,
              destination: landingPath,
            })
          }
        />
      );
    }

    return null;
  };

  const renderBody = () => {
    if (currentStep === 'role') {
      return <RelationshipQuestion onChoose={handleChooseRelationship} />;
    }

    if (currentStep === 'signin') {
      return (
        <StakeholderSignInCard
          door={selectedDoor}
          inviteToken={resolution.sanitizedInviteToken}
          participation={participationPreset}
          onSignedIn={setVerifiedUserId}
          onChangeRole={handleChangeRole}
        />
      );
    }

    return (
      <>
        {hasExistingMemberships ? (
          <ExistingWorkspacesHub
            signedInEmail={user?.email ?? null}
            memberships={memberships}
            selectedRoleLabel={explicitDoor ? descriptor.label : null}
            showingNewWorkspaceForm={showAddWorkspaceForm}
            onToggleNewWorkspaceForm={() => setShowAddWorkspaceForm((prev) => !prev)}
            onOpenMembership={handleOpenExistingMembership}
          />
        ) : null}

        {!hasExistingMemberships || showAddWorkspaceForm ? (
          explicitDoor ? (
            renderWorkspaceSetup()
          ) : (
            <RelationshipQuestion onChoose={handleChooseRelationship} />
          )
        ) : null}
      </>
    );
  };

  const { title: pageTitle, subtitle: pageSubtitle } = getOnboardingStepCopy({
    currentStep,
    roleLabel: descriptor.label,
    showingExistingHubOnly: hasExistingMemberships && !showAddWorkspaceForm,
  });

  return (
    <main className={styles.doorPage} data-testid="create-account-doors-page">
      <OnboardingStepHeader
        currentStep={currentStep}
        signedInEmail={signedInUserId ? (user?.email ?? 'Signed in') : null}
        onSelectStep={(step) => {
          if (step === 'role') handleChangeRole();
        }}
        onSignOut={signedInUserId ? handleSwitchAccount : undefined}
        signingOut={signingOut}
      />

      <div className={styles.doorCard}>
        <div className={styles.heroIntro}>
          {currentStep !== 'role' ? (
            <button
              type="button"
              className={styles.inlineBackBtn}
              data-testid="onboarding-back-btn"
              onClick={handleChangeRole}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Back to role selection
            </button>
          ) : null}
          <h1 className={styles.title}>{pageTitle}</h1>
          <p className={styles.heroSubtitle}>{pageSubtitle}</p>
        </div>

        {renderBody()}
      </div>

      <OnboardingFooter />
    </main>
  );
};

export default CreateAccountPage;
