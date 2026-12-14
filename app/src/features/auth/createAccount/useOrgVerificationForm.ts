import type React from 'react';
import { useEffect, useState } from 'react';
import { adminApi, provisionRoleDoorPrincipal } from '@api';
import { useToast } from '@components/ui/Toast';
import { useAuth } from '@contexts/AuthContext';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { useProfile } from '@contexts/UserProfileContext';
import {
  federatedNonprofitSearchWithOutcome,
  formatEin,
  type FederatedNonprofit,
} from '@lib/nonprofitFederatedSearch';
import {
  COMPANY_SIZE_OPTIONS,
  ORG_VERIFICATION_CONFIG,
  type OrgRoleDoorKind,
} from './orgVerificationConfig';

export interface OrgVerificationPayload {
  door: OrgRoleDoorKind;
  organizationName: string;
  ein: string;
  website: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  position: string;
  industry?: string;
  companySize?: string;
  destination: string;
}

export function useOrgVerificationForm(params: {
  door: OrgRoleDoorKind;
  userId: string;
  initialPick?: FederatedNonprofit | null;
  initialInviteToken?: string | null;
  onOpenWorkspace: (payload: OrgVerificationPayload) => void;
}) {
  const { door, userId, initialPick = null, initialInviteToken = null, onOpenWorkspace } = params;
  const config = ORG_VERIFICATION_CONFIG[door];
  const toast = useToast();
  const { user } = useAuth() as {
    user: {
      email?: string | null;
      user_metadata?: { full_name?: string; name?: string } | null;
    } | null;
  };
  const { fetchProfile } = useProfile() as {
    fetchProfile?: (uid?: string | null, opts?: { silent?: boolean }) => Promise<unknown>;
  };
  const { refreshMemberships } = useStakeholderPrincipal();

  const [searchingView, setSearchingView] = useState(false);
  const [mode, setMode] = useState<'claim' | 'join'>('claim');
  const [selectedMindLightOrgId, setSelectedMindLightOrgId] = useState<string | null>(
    initialPick?.source === 'mindlight' ? initialPick.id : null,
  );
  const [query, setQuery] = useState(initialPick?.name ?? '');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<FederatedNonprofit[]>([]);
  const [searchDone, setSearchDone] = useState(false);

  const [orgName, setOrgName] = useState(initialPick?.name ?? '');
  const [ein, setEin] = useState(initialPick?.ein ? formatEin(initialPick.ein) : '');
  const [website, setWebsite] = useState(initialPick?.website_url ?? '');
  const [address, setAddress] = useState(initialPick?.address ?? '');
  const [city, setCity] = useState(initialPick?.city ?? '');
  const [stateCode, setStateCode] = useState(initialPick?.state ?? '');
  const [zip, setZip] = useState(initialPick?.zip ?? '');
  const [industry, setIndustry] = useState('');
  const [companySize, setCompanySize] = useState(COMPANY_SIZE_OPTIONS[1]);
  const [annualPoolDollars, setAnnualPoolDollars] = useState('');
  const [inviteToken, setInviteToken] = useState(initialInviteToken ?? '');
  const [position, setPosition] = useState(config.positions[0]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setPosition(ORG_VERIFICATION_CONFIG[door].positions[0]);
    setSearchingView(false);
    setErrorMessage(null);
  }, [door]);

  useEffect(() => {
    if (initialInviteToken) setInviteToken(initialInviteToken);
  }, [initialInviteToken]);

  const handleSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setErrorMessage('Enter an organization name or EIN to search.');
      return;
    }
    setSearching(true);
    setErrorMessage(null);
    try {
      const outcome = await federatedNonprofitSearchWithOutcome(trimmed);
      setResults(outcome.rows.slice(0, 6));
      setSearchDone(true);
    } catch {
      setResults([]);
      setSearchDone(true);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectOrg = (org: FederatedNonprofit) => {
    setOrgName(org.name);
    setEin(org.ein ? formatEin(org.ein) : '');
    setWebsite(org.website_url ?? '');
    setAddress(org.address ?? '');
    setCity(org.city ?? '');
    setStateCode(org.state ?? '');
    setZip(org.zip ?? '');
    setSelectedMindLightOrgId(org.source === 'mindlight' ? org.id : null);
    setMode(org.owner_id ? 'join' : 'claim');
    setErrorMessage(null);
    setSearchingView(false);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = orgName.trim();
    if (!cleanName) {
      setErrorMessage(`Enter your ${config.nameLabel.toLowerCase()} to continue.`);
      return;
    }
    let annualPoolCents: number | undefined;
    if (door === 'corporate' && annualPoolDollars.trim().length > 0) {
      const parsed = Number(annualPoolDollars.replace(/[$,\s]/g, ''));
      if (!Number.isFinite(parsed) || parsed < 0) {
        setErrorMessage('Enter a non-negative dollar amount for the annual matching cap.');
        return;
      }
      annualPoolCents = Math.round(parsed * 100);
    }
    if (door === 'nonprofit' && !confirmed) {
      setErrorMessage(
        'Confirm your affiliation and organization details before opening your workspace.',
      );
      return;
    }

    setErrorMessage(null);
    const basePayload = {
      door,
      organizationName: cleanName,
      ein: ein.trim(),
      website: website.trim(),
      address: address.trim(),
      city: city.trim(),
      state: stateCode.trim(),
      zip: zip.trim(),
      position,
      ...(door === 'corporate' ? { industry: industry.trim(), companySize } : {}),
    };

    setBusy(true);
    try {
      if (door === 'nonprofit') {
        const workEmail = (user?.email ?? '').trim().toLowerCase();
        const fullName =
          (user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? '').trim() ||
          workEmail.split('@')[0] ||
          cleanName;
        const cleanEin = ein.replace(/\D/g, '');
        const outcome =
          selectedMindLightOrgId &&
          typeof adminApi.linkCreateAccountExistingNonprofit === 'function'
            ? await adminApi.linkCreateAccountExistingNonprofit({
                adminIntent: mode === 'claim',
                fullName,
                nonprofitId: selectedMindLightOrgId,
                positionTitle: position,
              })
            : cleanEin.length === 9 && typeof adminApi.createAccountProvisionFromEin === 'function'
              ? await adminApi.createAccountProvisionFromEin({
                  ein: cleanEin,
                  workEmail,
                  organizationName: cleanName,
                  fullName,
                  positionTitle: position,
                  ...(website.trim() ? { websiteUrl: website.trim() } : {}),
                })
              : { data: { dashboardPath: '/dashboard' }, error: null };

        if (outcome?.error) {
          const msg =
            (outcome.error as { message?: string }).message ??
            'Could not provision your nonprofit workspace.';
          setErrorMessage(msg);
          toast.error(msg);
          return;
        }
        await fetchProfile?.(userId, { silent: true });
        await refreshMemberships();
        toast.success(`${cleanName} workspace ready.`);
        const nextPath =
          (outcome?.data as { dashboardPath?: string | null } | null)?.dashboardPath ||
          '/dashboard';
        onOpenWorkspace({ ...basePayload, destination: nextPath });
        return;
      }

      const outcome = await provisionRoleDoorPrincipal({
        door,
        userId,
        displayName: cleanName,
        inviteToken: inviteToken.trim() || null,
        annualPoolCents,
        ...(ein.trim() ? { ein: ein.trim() } : {}),
        ...(position ? { title: position } : {}),
        metadata: {
          position,
          ...(address.trim() ? { address: address.trim() } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
          ...(stateCode.trim() ? { state: stateCode.trim() } : {}),
          ...(zip.trim() ? { zip: zip.trim() } : {}),
          ...(door === 'corporate'
            ? {
                ...(website.trim() ? { website: website.trim() } : {}),
                ...(industry.trim() ? { industry: industry.trim() } : {}),
                companySize,
              }
            : {}),
        },
      });
      if (outcome.error || !outcome.data) {
        const msg = outcome.error?.message ?? 'Could not provision your workspace.';
        setErrorMessage(msg);
        toast.error(msg);
        return;
      }
      await refreshMemberships();
      toast.success(`${cleanName} workspace ready.`);
      onOpenWorkspace({ ...basePayload, destination: outcome.data.landingPath });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not provision your workspace.';
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return {
    config,
    searchingView,
    setSearchingView,
    mode,
    setMode,
    query,
    setQuery,
    searching,
    results,
    searchDone,
    orgName,
    setOrgName,
    ein,
    setEin,
    website,
    setWebsite,
    address,
    setAddress,
    city,
    setCity,
    stateCode,
    setStateCode,
    zip,
    setZip,
    industry,
    setIndustry,
    companySize,
    setCompanySize,
    annualPoolDollars,
    setAnnualPoolDollars,
    inviteToken,
    setInviteToken,
    position,
    setPosition,
    confirmed,
    setConfirmed,
    busy,
    errorMessage,
    handleSearch,
    handleSelectOrg,
    handleSubmit,
  };
}
