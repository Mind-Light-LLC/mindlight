import React, { useCallback, useMemo, useState } from 'react';
import { ExternalLink, Link2, Copy } from 'lucide-react';
import { campaignsApi } from '@/api';
import { useToast } from '@components/ui/Toast';
import CustomSelect from '@components/ui/CustomSelect';
import Checkbox from '@components/ui/Checkbox';
import { buildEmbedIframeSnippet, buildHostedGivingUrl } from '../utils/hostedGivingUrls';

const LAYOUT_OPTIONS = [
  { value: 'default', label: 'Balanced' },
  { value: 'story_first', label: 'Story first' },
  { value: 'thermometer_first', label: 'Goal first' },
  { value: 'entities_first', label: 'Designations first' },
] as const;

export type CampaignGivingPublishCardCampaign = {
  id: string | number;
  name?: string | null;
  status?: string | null;
  public_giving_enabled?: boolean | null;
  giving_layout_variant?: string | null;
};

export interface CampaignGivingPublishCardProps {
  nonprofitId: string | null | undefined;
  campaign: CampaignGivingPublishCardCampaign | null;
  stripeAccountId?: string | null;
  chargesEnabled?: boolean;
  allowDonations?: boolean | null;
  canEditCampaigns: boolean;
  isDemoMode?: boolean;
  onCampaignsRefresh?: () => void | Promise<void>;
}

export function CampaignGivingPublishCard({
  nonprofitId,
  campaign,
  stripeAccountId,
  chargesEnabled = false,
  allowDonations = true,
  canEditCampaigns,
  isDemoMode,
  onCampaignsRefresh,
}: CampaignGivingPublishCardProps) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);

  const npId = nonprofitId ? String(nonprofitId) : '';
  const cid = campaign ? String(campaign.id) : '';
  const activeStatus = String(campaign?.status || '').toLowerCase() === 'active';

  const hostedUrl = useMemo(() => {
    if (!npId || !cid) return '';
    const variant =
      (campaign?.giving_layout_variant &&
      LAYOUT_OPTIONS.some((o) => o.value === campaign.giving_layout_variant)
        ? campaign.giving_layout_variant
        : null) || null;
    return buildHostedGivingUrl(npId, cid, { layout: variant });
  }, [npId, cid, campaign?.giving_layout_variant]);

  const iframeSnippet = useMemo(() => {
    if (!npId || !cid) return '';
    return buildEmbedIframeSnippet(npId, cid);
  }, [npId, cid]);

  const copyText = useCallback(
    async (label: string, text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        toast.success(`${label} copied`);
      } catch {
        toast.error('Clipboard unavailable');
      }
    },
    [toast],
  );

  const patchCampaign = useCallback(
    async (payload: Record<string, unknown>) => {
      if (!campaign?.id || !canEditCampaigns || isDemoMode) return;
      setSaving(true);
      try {
        const { error } = await campaignsApi.update(campaign.id, payload);
        if (error) throw error;
        toast.success('Campaign updated');
        await onCampaignsRefresh?.();
      } catch (e) {
        console.error(e);
        toast.error('Could not save campaign settings');
      } finally {
        setSaving(false);
      }
    },
    [campaign?.id, canEditCampaigns, isDemoMode, onCampaignsRefresh, toast],
  );

  if (!campaign || !npId || !cid) return null;

  const stripeOk = Boolean(stripeAccountId) && chargesEnabled;
  const donationsOk = allowDonations !== false;

  return (
    <div
      style={{
        gridColumn: '1 / -1',
        borderRadius: '16px',
        padding: '1rem 1.1rem',
        background: 'linear-gradient(135deg, rgba(212,175,55,0.08), rgba(255,255,255,0.92))',
        border: '1px solid rgba(212,175,55,0.25)',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 220px' }}>
          <div
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              color: '#854d0e',
              letterSpacing: '0.06em',
            }}
          >
            PUBLIC GIVING
          </div>
          <div
            style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', marginTop: '0.15rem' }}
          >
            Hosted donate page & embed
          </div>
          <p
            style={{
              margin: '0.35rem 0 0',
              fontSize: '0.78rem',
              color: '#64748b',
              lineHeight: 1.5,
            }}
          >
            Publish a public page on mindlight.studio and optionally embed it with an iframe
            (`?embed=1`).
          </p>
        </div>

        <label
          style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', minWidth: '200px' }}
        >
          <span style={{ fontSize: '0.7rem', fontWeight: 600, color: '#64748b' }}>
            Layout preset
          </span>
          <CustomSelect
            value={
              LAYOUT_OPTIONS.some((o) => o.value === campaign.giving_layout_variant)
                ? String(campaign.giving_layout_variant)
                : 'default'
            }
            disabled={!canEditCampaigns || Boolean(isDemoMode) || saving}
            onChange={(ev) =>
              patchCampaign({ giving_layout_variant: ev.target.value || 'default' })
            }
          >
            {LAYOUT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </CustomSelect>
        </label>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            marginTop: '1.35rem',
            fontSize: '0.82rem',
            fontWeight: 600,
            color: '#0f172a',
          }}
        >
          <Checkbox
            checked={Boolean(campaign.public_giving_enabled)}
            disabled={!canEditCampaigns || Boolean(isDemoMode) || saving || !activeStatus}
            onChange={(ev) => patchCampaign({ public_giving_enabled: ev.target.checked })}
          />
          Published
        </label>
      </div>

      {!activeStatus ? (
        <p style={{ margin: '0.65rem 0 0', fontSize: '0.78rem', color: '#b45309' }}>
          Only <strong>active</strong> campaigns can go live on the public donate page.
        </p>
      ) : null}

      {!donationsOk ? (
        <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', color: '#b91c1c' }}>
          Donations are disabled for this organization — enable them in nonprofit settings first.
        </p>
      ) : null}

      {!stripeOk ? (
        <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', color: '#b45309' }}>
          Stripe Connect must be active with charges enabled before donors can check out.
        </p>
      ) : null}

      {isDemoMode ? (
        <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
          Demo workspace — publishing controls are read-only.
        </p>
      ) : null}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.85rem' }}>
        <button
          type="button"
          disabled={!hostedUrl}
          onClick={() => hostedUrl && copyText('Hosted URL', hostedUrl)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.45rem 0.65rem',
            borderRadius: '12px',
            border: '1px solid rgba(0,0,0,0.12)',
            background: '#fff',
            fontSize: '0.78rem',
            fontWeight: 600,
            cursor: hostedUrl ? 'pointer' : 'not-allowed',
          }}
        >
          <Link2 size={14} /> Copy link
        </button>
        <button
          type="button"
          disabled={!iframeSnippet}
          onClick={() => iframeSnippet && copyText('Embed snippet', iframeSnippet)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.45rem 0.65rem',
            borderRadius: '12px',
            border: '1px solid rgba(0,0,0,0.12)',
            background: '#fff',
            fontSize: '0.78rem',
            fontWeight: 600,
            cursor: iframeSnippet ? 'pointer' : 'not-allowed',
          }}
        >
          <Copy size={14} /> Copy iframe HTML
        </button>
        <button
          type="button"
          disabled={!hostedUrl}
          onClick={() => hostedUrl && window.open(hostedUrl, '_blank', 'noopener,noreferrer')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.45rem 0.65rem',
            borderRadius: '12px',
            border: '1px solid rgba(99,91,255,0.35)',
            background: 'rgba(99,91,255,0.07)',
            fontSize: '0.78rem',
            fontWeight: 700,
            color: '#4338ca',
            cursor: hostedUrl ? 'pointer' : 'not-allowed',
          }}
        >
          <ExternalLink size={14} /> Preview
        </button>
      </div>
    </div>
  );
}
