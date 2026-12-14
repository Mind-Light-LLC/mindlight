import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { campaignsApi } from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import {
  CampaignGivingPublishCard,
  type CampaignGivingPublishCardCampaign,
} from '@features/public-giving';
import { SettingsSection } from '../shell/SettingsSection';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import type { GivingOrgInfo } from './givingModel';

export type GivingLinksSectionProps = {
  info: GivingOrgInfo;
  canManage: boolean;
  isDemoMode: boolean;
};

const CAMPAIGN_FIELDS =
  'id, name, status, goal_amount, current_amount, public_giving_enabled, giving_layout_variant';

/**
 * Donation links and embeds. Each link points at a fund or campaign, so the
 * operator picks one and gets a shareable `mindlight.studio/donate/...` URL plus
 * a copy-paste iframe. Reuses the proven `CampaignGivingPublishCard` rather than
 * rebuilding link/embed generation.
 */
export function GivingLinksSection({ info, canManage, isDemoMode }: GivingLinksSectionProps) {
  const { nonprofitId } = info;
  const [campaigns, setCampaigns] = useState<CampaignGivingPublishCardCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('');

  const load = useCallback(async () => {
    if (!nonprofitId) {
      setCampaigns([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setFailed(false);
    try {
      const { data, error } = await campaignsApi.queryCampaigns((q) =>
        q
          .select(CAMPAIGN_FIELDS)
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: false })
          .limit(50),
      );
      if (error) throw error;
      setCampaigns((data as CampaignGivingPublishCardCampaign[]) ?? []);
    } catch (err) {
      console.error('[GivingLinks] Failed to load campaigns:', err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    load();
  }, [load]);

  // Default to the first active campaign, otherwise the newest.
  useEffect(() => {
    if (selectedId || campaigns.length === 0) return;
    const active = campaigns.find((c) => String(c.status || '').toLowerCase() === 'active');
    setSelectedId(String((active ?? campaigns[0]).id));
  }, [campaigns, selectedId]);

  const selected = useMemo(
    () => campaigns.find((c) => String(c.id) === selectedId) ?? null,
    [campaigns, selectedId],
  );

  return (
    <SettingsSection
      title="Donation links and embeds"
      description="Share a link or embed a donation page for any fund or campaign. Links point to your page on mindlight.studio."
    >
      <div style={{ padding: '1.1rem 1.25rem', fontFamily: T.font }}>
        {loading ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: T.muted,
              fontSize: '0.85rem',
            }}
          >
            <Loader2 size={15} aria-hidden className="animate-spin" /> Loading your funds and
            campaigns…
          </div>
        ) : failed ? (
          <p style={{ margin: 0, fontSize: '0.85rem', color: '#b91c1c' }}>
            Could not load your campaigns. Refresh to try again.
          </p>
        ) : campaigns.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.85rem', lineHeight: 1.55, color: T.muted }}>
            You have no funds or campaigns yet. Create a campaign in your workspace to generate a
            shareable donation link.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <label
              style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', maxWidth: 360 }}
            >
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: T.muted }}>
                Fund or campaign
              </span>
              <CustomSelect value={selectedId} onChange={(ev) => setSelectedId(ev.target.value)}>
                {campaigns.map((c) => (
                  <option key={String(c.id)} value={String(c.id)}>
                    {c.name || `Campaign ${c.id}`}
                    {String(c.status || '').toLowerCase() === 'active' ? '' : ' (draft)'}
                  </option>
                ))}
              </CustomSelect>
            </label>

            <CampaignGivingPublishCard
              nonprofitId={nonprofitId}
              campaign={selected}
              stripeAccountId={info.stripeAccountId}
              chargesEnabled={info.chargesEnabled}
              canEditCampaigns={canManage}
              isDemoMode={isDemoMode}
              onCampaignsRefresh={load}
            />
          </div>
        )}
      </div>
    </SettingsSection>
  );
}
