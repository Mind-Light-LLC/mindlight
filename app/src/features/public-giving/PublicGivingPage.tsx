import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { track, publicGivingApi } from '@/api';
import type { GivingInterval } from '@api/domains/publicGiving';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { usePublicGivingBundle } from './hooks/usePublicGivingBundle';
import { GivingCampaignSections } from './components/GivingCampaignSections';
import { buildCampaignEntitySig } from './utils/hostedGivingUrls';
import { OrgLogo } from '@components/ui';

export default function PublicGivingPage() {
  const alertDialog = useAlertDialog();
  const { nonprofitId = '', campaignId = '' } = useParams<{
    nonprofitId: string;
    campaignId: string;
  }>();
  const [searchParams] = useSearchParams();
  const embed = searchParams.get('embed') === '1';
  const layoutParam = searchParams.get('layout');

  const { data, isLoading, isError, error, refetch } = usePublicGivingBundle(
    nonprofitId,
    campaignId,
    layoutParam,
  );

  const [amount, setAmount] = useState(50);
  const [frequency, setFrequency] = useState<GivingInterval>('once');
  const [busy, setBusy] = useState(false);
  const [donorEmail, setDonorEmail] = useState('');
  const [donorName, setDonorName] = useState('');

  useEffect(() => {
    if (!nonprofitId || !campaignId) return;
    track('public_giving_page_view', {
      nonprofit_id: nonprofitId,
      campaign_id: campaignId,
      embed,
      layout: layoutParam || null,
    }).catch(() => {});
  }, [nonprofitId, campaignId, embed, layoutParam]);

  const variant = useMemo(() => {
    const fromBundle = data?.layout_variant;
    return (layoutParam || fromBundle || 'default') as string;
  }, [data?.layout_variant, layoutParam]);

  useEffect(() => {
    if (!data?.campaign) return;
    const tiers = Array.isArray(data.campaign.donation_tiers)
      ? (data.campaign.donation_tiers as unknown[])
      : [];
    const first = tiers[0] as Record<string, unknown> | undefined;
    const a = Number(first?.amount ?? first?.value ?? 0);
    if (Number.isFinite(a) && a > 0) setAmount(a);
  }, [data?.campaign]);

  const hostedBaseUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}${window.location.pathname}`;
  }, []);

  const handleCheckout = async () => {
    if (!nonprofitId || !campaignId || !data) return;
    setBusy(true);
    track('public_giving_checkout_started', {
      nonprofit_id: nonprofitId,
      campaign_id: campaignId,
      embed,
      interval: frequency,
    }).catch(() => {});
    try {
      const sig = buildCampaignEntitySig(data.entities);
      const { data: checkout, error: chkErr } = await publicGivingApi.createPublicCheckout({
        nonprofitId,
        campaignId,
        amount,
        hostedGivingBaseUrl: hostedBaseUrl,
        donorEmail: donorEmail.trim() || undefined,
        donorName: donorName.trim() || undefined,
        givingSurface: embed ? 'embed' : 'hosted',
        layoutVariant: variant,
        campaignEntitySig: sig || undefined,
        interval: frequency,
      });
      if (chkErr) throw chkErr;
      const url = (checkout as { url?: string })?.url;
      if (url) window.location.href = url;
    } catch (e) {
      console.error(e);
      alertDialog({
        title: 'Checkout could not start',
        message: 'Please try again or contact support@mindlight.studio.',
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const shellPad = embed ? '1rem' : 'clamp(1rem, 4vw, 2.5rem)';

  if (isLoading) {
    return (
      <div style={{ padding: shellPad, fontFamily: 'system-ui', color: '#64748b' }}>Loading…</div>
    );
  }

  if (isError || !data) {
    return (
      <div style={{ padding: shellPad, fontFamily: 'system-ui', maxWidth: '560px' }}>
        <h1 style={{ fontSize: '1.25rem', color: '#0f172a' }}>This page isn’t available</h1>
        <p style={{ color: '#64748b', fontSize: '0.9rem' }}>
          {(error as Error)?.message || 'The campaign may be unpublished or still in draft.'}
        </p>
        <button
          type="button"
          onClick={() => refetch()}
          style={{ marginTop: '0.75rem', padding: '0.45rem 0.75rem', cursor: 'pointer' }}
        >
          Retry
        </button>
      </div>
    );
  }

  const logo = data.nonprofit.logo_url;

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(180deg, rgba(212,175,55,0.06), transparent 28%), #faf7f0',
        padding: shellPad,
        fontFamily: '"Manrope", system-ui, sans-serif',
      }}
    >
      <article style={{ maxWidth: '720px', margin: '0 auto' }}>
        <header
          style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}
        >
          {logo ? (
            // contain, not cover: a donor-facing header is the last place to
            // crop an org's own wordmark to fit a square.
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '52px',
                height: '52px',
                borderRadius: '12px',
                padding: '5px',
                boxSizing: 'border-box',
                flexShrink: 0,
                overflow: 'hidden',
                background: '#ffffff',
                border: '1px solid rgba(15, 23, 42, 0.08)',
              }}
            >
              {/* Hotlinked from the org's own site in almost every case, so a
                  dead URL collapses to the plain plate rather than showing a
                  broken glyph to a donor mid-gift. */}
              <OrgLogo
                src={logo}
                alt=""
                fallback={null}
                style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
              />
            </span>
          ) : (
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '12px',
                background: 'rgba(212,175,55,0.25)',
              }}
            />
          )}
          <div>
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#64748b',
                letterSpacing: '0.06em',
              }}
            >
              PUBLIC GIVING
            </div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
              {data.nonprofit.name}
            </div>
          </div>
        </header>

        <div
          style={{
            background: '#fff',
            borderRadius: '20px',
            border: '1px solid rgba(15,23,42,0.08)',
            padding: '1.25rem 1.35rem',
            boxShadow: '0 12px 40px rgba(15,23,42,0.06)',
          }}
        >
          <GivingCampaignSections
            bundle={data}
            variant={variant}
            selectedAmount={amount}
            onSelectAmount={setAmount}
            frequency={frequency}
            onSelectFrequency={setFrequency}
            onCheckout={handleCheckout}
            checkoutBusy={busy}
            donorEmail={donorEmail}
            donorName={donorName}
            onDonorEmail={setDonorEmail}
            onDonorName={setDonorName}
            stripeReady={data.stripe_ready}
          />
        </div>

        <footer
          style={{ marginTop: '1.25rem', fontSize: '0.72rem', color: '#94a3b8', lineHeight: 1.5 }}
        >
          Secure card processing by Stripe. Funds route to the nonprofit’s connected Stripe account;
          Mind Light does not keep the gift amount. Read our terms and privacy at{' '}
          <a href="https://mindlight.studio/legal">mindlight.studio/legal</a>.
        </footer>
      </article>
    </div>
  );
}
