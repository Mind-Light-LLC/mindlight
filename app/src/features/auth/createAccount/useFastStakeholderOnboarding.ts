import type React from 'react';
import { useEffect, useState } from 'react';
import { provisionRoleDoorPrincipal } from '@api';
import { useToast } from '@components/ui/Toast';
import { useAuth } from '@contexts/AuthContext';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { getStakeholderRoleDoorOption, type NonNonprofitRoleDoorKind } from './accountTypeDoor';
import {
  PARTICIPATION_KEYS,
  participationFromPreset,
  type ParticipationChoice,
  type ParticipationKey,
  type ParticipationPreset,
} from './participationPreset';

interface AuthHookShape {
  user: { user_metadata?: { full_name?: string; name?: string } | null } | null;
}

/** Donor and beneficiary workspaces belong to a person, so their name is the workspace name. */
const isIndividualDoor = (door: NonNonprofitRoleDoorKind): boolean =>
  door === 'donor' || door === 'beneficiary';

/**
 * The person step: name the workspace and open it. Signing in happens before
 * this, in `useStakeholderSignIn`, so a signed-in user id is required here.
 */
export function useFastStakeholderOnboarding(params: {
  door: NonNonprofitRoleDoorKind;
  userId: string;
  initialInviteToken: string | null;
  initialParticipation: ParticipationPreset | null;
  onProvisioned: (landingPath: '/dashboard' | '/onboarding') => void;
}) {
  const { door, userId, initialInviteToken, initialParticipation, onProvisioned } = params;
  const option = getStakeholderRoleDoorOption(door);
  const toast = useToast();
  const { refreshMemberships } = useStakeholderPrincipal();
  const { user } = useAuth() as AuthHookShape;

  const [displayName, setDisplayName] = useState('');
  const [annualPoolDollars, setAnnualPoolDollars] = useState('');
  // The donor door is also the volunteer door, and one person can be both.
  const [participation, setParticipation] = useState<ParticipationChoice>(() =>
    participationFromPreset(initialParticipation),
  );
  const toggleParticipation = (key: ParticipationKey) =>
    setParticipation((current) => ({ ...current, [key]: !current[key] }));
  const [inviteToken, setInviteToken] = useState(initialInviteToken ?? '');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialInviteToken) setInviteToken(initialInviteToken);
  }, [initialInviteToken]);

  useEffect(() => {
    setErrorMessage(null);
  }, [door]);

  // Individuals are named by Google already, so offer that name instead of an empty box.
  const googleName = (user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? '').trim();
  useEffect(() => {
    if (!googleName || !isIndividualDoor(door)) return;
    setDisplayName((current) => (current ? current : googleName));
  }, [googleName, door]);

  const failWith = (msg: string, notifyToast = false) => {
    setErrorMessage(msg);
    if (notifyToast) toast.error(msg);
  };

  const handleProvision = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    const cleanName = displayName.trim();
    if (!cleanName) {
      failWith('Enter a workspace or profile name to continue.');
      return;
    }
    let annualPoolCents: number | undefined;
    if (door === 'corporate' && annualPoolDollars.trim().length > 0) {
      const parsedDollars = Number(annualPoolDollars.replace(/[$,\s]/g, ''));
      if (!Number.isFinite(parsedDollars) || parsedDollars < 0) {
        failWith('Enter a non-negative dollar amount for the annual matching cap.');
        return;
      }
      annualPoolCents = Math.round(parsedDollars * 100);
    }
    const chosenParticipation = PARTICIPATION_KEYS.filter((key) => participation[key]);
    if (door === 'donor' && chosenParticipation.length === 0) {
      failWith('Choose how you want to take part: give, volunteer, or both.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      const outcome = await provisionRoleDoorPrincipal({
        door,
        userId,
        displayName: cleanName,
        inviteToken: inviteToken.trim() || null,
        annualPoolCents,
        ...(door === 'donor' ? { metadata: { participation: chosenParticipation } } : {}),
      });
      if (outcome.error || !outcome.data) {
        failWith(outcome.error?.message ?? 'Could not provision your workspace.', true);
        return;
      }
      await refreshMemberships();
      toast.success(`${option.descriptor.label} workspace ready.`);
      onProvisioned(outcome.data.landingPath);
    } catch (err) {
      failWith(err instanceof Error ? err.message : 'Could not provision your workspace.', true);
    } finally {
      setBusy(false);
    }
  };

  return {
    option,
    displayName,
    setDisplayName,
    annualPoolDollars,
    setAnnualPoolDollars,
    inviteToken,
    setInviteToken,
    busy,
    errorMessage,
    participation,
    toggleParticipation,
    handleProvision,
  };
}
