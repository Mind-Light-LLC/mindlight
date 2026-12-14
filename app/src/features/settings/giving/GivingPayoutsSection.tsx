import React, { useEffect, useState } from 'react';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { CheckCircle2, AlertTriangle, ExternalLink, Loader2, Clock } from 'lucide-react';
import { financialsApi, updateNonprofit } from '@api';
import { useToast } from '@components/ui/Toast';
import { SettingsSection } from '../shell/SettingsSection';
import { SettingsCtaButton, SettingsToggle } from '../components/settingsUi';
import { maskStripeAccountId, type GivingOrgInfo } from './givingModel';
import { deriveGivingReadiness, type GivingReadiness } from './connectStatusModel';
import { useConnectStatus } from './useConnectStatus';
import { StripeRequirementsList } from './StripeRequirementsList';

export type GivingPayoutsSectionProps = {
  info: GivingOrgInfo;
  canManage: boolean;
};

/** Where an org finishes verification; the tab is URL-reachable (settingsNavModel). */
const VERIFICATION_HREF = '/dashboard?tab=verification';

type Headline = { title: string; body: string; tone: 'ok' | 'wait' | 'todo' };

function headlineFor(r: GivingReadiness, masked: string | null): Headline {
  switch (r.kind) {
    case 'not_connected':
      return {
        tone: 'todo',
        title: 'Payouts not set up',
        body: 'Connect Stripe so gifts from your donation links reach your bank account.',
      };
    case 'needs_info':
      return {
        tone: 'todo',
        title: 'Stripe needs more information',
        body: r.disabledReason ?? 'Finish Stripe setup before your donation links can take gifts.',
      };
    case 'under_review':
      return {
        tone: 'wait',
        title: 'Stripe is reviewing your details',
        body: 'Nothing to do right now. Stripe will email you if it needs anything else.',
      };
    case 'needs_verification':
      return {
        tone: 'todo',
        title: 'Payouts connected, verification needed',
        body: r.switchOn
          ? 'Your donations switch is on, but checkout stays closed until your organization is verified.'
          : 'Donations stay closed until your organization is verified.',
      };
  }
  return {
    tone: 'ok',
    title: 'Payouts connected',
    body: masked ? `Stripe account ${masked} can accept charges.` : 'Stripe can accept charges.',
  };
}

/**
 * Payout readiness for public giving. "Connect Stripe" launches Stripe Connect
 * Express onboarding via `connect-account` (an Account Link redirect). The
 * panel reads the live `connect-account-status` on load, so an org returning
 * from Stripe sees where it stands without waiting for a webhook, and shows
 * exactly what Stripe still needs. The `allow_donations` switch appears only
 * once a gift would actually go through: charges on and the org verified.
 */
export function GivingPayoutsSection({ info, canManage }: GivingPayoutsSectionProps) {
  const { nonprofitId } = info;
  const masked = maskStripeAccountId(info.stripeAccountId);
  const toast = useToast();
  const status = useConnectStatus(nonprofitId, canManage && Boolean(info.stripeAccountId));

  const [connecting, setConnecting] = useState(false);
  const [savingDonations, setSavingDonations] = useState(false);
  const [acceptingDonations, setAcceptingDonations] = useState(info.allowDonations);

  useEffect(() => {
    setAcceptingDonations(info.allowDonations);
  }, [info.allowDonations]);

  const readiness = deriveGivingReadiness({
    stripeAccountId: info.stripeAccountId,
    chargesEnabled: info.chargesEnabled,
    verificationStatus: info.verificationStatus,
    allowDonations: acceptingDonations,
    live: status.data ?? null,
  });
  const headline = headlineFor(readiness, masked);

  const handleConnect = async () => {
    if (!canManage || !nonprofitId || connecting) return;
    setConnecting(true);
    try {
      const { data, error } = await financialsApi.createStripeConnectAccount({
        nonprofitId,
        returnUrl: window.location.href,
      });
      if (error) throw error;
      if (!data?.url) throw new Error('Stripe did not return an onboarding link.');
      window.location.href = data.url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not start Stripe onboarding.');
      setConnecting(false);
    }
  };

  const handleDonationsToggle = async (checked: boolean) => {
    if (!canManage || !nonprofitId || savingDonations || readiness.kind !== 'ready') return;
    setSavingDonations(true);
    try {
      const { error } = await updateNonprofit(nonprofitId, { allow_donations: checked });
      if (error) throw error;
      setAcceptingDonations(checked);
      toast.success(checked ? 'Donations are on.' : 'Donations are paused.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the donations switch.');
    } finally {
      setSavingDonations(false);
    }
  };

  const Icon =
    headline.tone === 'ok' ? CheckCircle2 : headline.tone === 'wait' ? Clock : AlertTriangle;
  const showConnect = readiness.kind === 'not_connected' || readiness.kind === 'needs_info';

  return (
    <SettingsSection
      title="Payouts"
      description="Connect Stripe so donations from your links reach your organization."
    >
      <div style={{ padding: '1.1rem 1.25rem', fontFamily: T.font }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
          <Icon
            size={18}
            aria-hidden
            style={{
              color: headline.tone === 'ok' ? T.success : T.gold,
              flexShrink: 0,
              marginTop: 2,
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.92rem', fontWeight: 600, color: T.ink }}>
              {headline.title}
            </div>
            <p
              style={{
                margin: '0.25rem 0 0',
                fontSize: '0.82rem',
                lineHeight: 1.55,
                color: T.muted,
              }}
            >
              {headline.body}
            </p>
            {status.isFetching && !status.data && (
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: T.muted }}>
                Checking Stripe…
              </p>
            )}
            {status.isError && (
              <p
                role="status"
                style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: T.muted }}
              >
                Could not reach Stripe just now. Showing the last saved status.
              </p>
            )}
            {readiness.kind === 'needs_info' && (
              <StripeRequirementsList
                due={readiness.due}
                pastDue={readiness.pastDue}
                deadline={readiness.deadline}
              />
            )}
            {readiness.kind === 'needs_verification' && (
              <a
                href={VERIFICATION_HREF}
                style={{
                  display: 'inline-block',
                  marginTop: '0.6rem',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  color: T.gold,
                }}
              >
                Finish verification
              </a>
            )}
          </div>
        </div>

        {showConnect && (
          <div style={{ marginTop: '1rem' }}>
            <SettingsCtaButton
              variant="primary"
              size="compact"
              icon={
                connecting ? (
                  <Loader2 size={14} className="spin" aria-hidden />
                ) : (
                  <ExternalLink size={14} aria-hidden />
                )
              }
              disabled={!canManage || connecting}
              onClick={handleConnect}
            >
              {connecting
                ? 'Opening Stripe…'
                : readiness.kind === 'needs_info'
                  ? 'Continue Stripe setup'
                  : 'Connect Stripe'}
            </SettingsCtaButton>
            {!canManage && (
              <p style={{ margin: '0.5rem 0 0', fontSize: '0.78rem', color: T.muted }}>
                Connecting payouts requires an organization administrator.
              </p>
            )}
          </div>
        )}

        {readiness.kind === 'ready' && (
          <div style={{ marginTop: '1.1rem' }}>
            <SettingsToggle
              checked={acceptingDonations}
              onChange={handleDonationsToggle}
              disabled={!canManage}
              loading={savingDonations}
              label="Accept donations"
            />
            <p style={{ margin: '0.45rem 0 0 3rem', fontSize: '0.78rem', color: T.muted }}>
              {acceptingDonations
                ? 'Donations are on. Your donation links and map profile can take gifts.'
                : 'Off by default. Turn this on to let your donation links and map profile take gifts.'}
            </p>
          </div>
        )}
      </div>
    </SettingsSection>
  );
}
