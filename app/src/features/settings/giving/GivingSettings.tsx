/**
 * @module features/settings/giving/GivingSettings
 *
 * Settings > Giving: the home for accepting donations. Giving launches through
 * shareable donation links and embeddable widgets (not a public directory yet),
 * so this panel connects payouts, generates a link/embed per fund or campaign,
 * and surfaces receipt posture. It is a composition over the existing
 * `@features/public-giving` pieces, not a rebuild.
 *
 * Admin-only (gated by the nav model `adminOnly` + `orgSettingsPanels`). Themed
 * with the warm-paper `SETTINGS_THEME` tokens.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { volunteerValueSettingsApi } from '@api';
import { useToast } from '@components/ui/Toast';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { SettingsBackButton } from '../components/settingsUi';
import { SettingsGroup, SettingsPanelHeader, SettingsRow } from '../shell';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { maskStripeAccountId, readGivingOrgInfo } from './givingModel';
import { GivingPayoutsSection } from './GivingPayoutsSection';
import { GivingLinksSection } from './GivingLinksSection';
import { GivingReceiptsSection } from './GivingReceiptsSection';

const DEFAULT_NATIONAL_VOLUNTEER_RATE = 33.49;

export type GivingSettingsProps = {
  nonprofit?: Record<string, unknown> | null;
  /** Return to the settings home (rail stays visible). */
  onBack: () => void;
  /** Whether the current member can manage organization settings. */
  canManage: boolean;
};

export function GivingSettings({ nonprofit = null, onBack, canManage }: GivingSettingsProps) {
  const { isDemoMode = false } = useWorkspace() as { isDemoMode?: boolean };
  const toast = useToast();
  const info = useMemo(() => readGivingOrgInfo(nonprofit), [nonprofit]);

  const [volunteerRate, setVolunteerRate] = useState<string>(() =>
    DEFAULT_NATIONAL_VOLUNTEER_RATE.toFixed(2),
  );
  const [editingRate, setEditingRate] = useState(false);
  const [rateError, setRateError] = useState<string | null>(null);

  useEffect(() => {
    if (!info.nonprofitId) return undefined;
    let cancelled = false;
    void volunteerValueSettingsApi.get(info.nonprofitId).then(({ data, error }) => {
      if (cancelled || error || !data) return;
      const rate =
        typeof data.custom_rate === 'number' && data.custom_rate > 0
          ? data.custom_rate
          : typeof data.state_rate === 'number' && data.state_rate > 0
            ? data.state_rate
            : typeof data.national_rate === 'number' && data.national_rate > 0
              ? data.national_rate
              : DEFAULT_NATIONAL_VOLUNTEER_RATE;
      setVolunteerRate(rate.toFixed(2));
    });
    return () => {
      cancelled = true;
    };
  }, [info.nonprofitId]);

  const handleSaveRate = async () => {
    const parsed = Number(volunteerRate);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setRateError('Enter a valid hourly dollar rate.');
      return;
    }
    setRateError(null);
    if (info.nonprofitId) {
      const { error } = await volunteerValueSettingsApi.save(info.nonprofitId, {
        calculation_method:
          Math.abs(parsed - DEFAULT_NATIONAL_VOLUNTEER_RATE) < 0.005 ? 'national' : 'custom',
        national_rate: DEFAULT_NATIONAL_VOLUNTEER_RATE,
        state_rate: null,
        state_code: 'CA',
        custom_rate: parsed,
        role_rates: {},
      });
      if (error) {
        setRateError('Could not save volunteer hour rate.');
        return;
      }
    }
    setVolunteerRate(parsed.toFixed(2));
    setEditingRate(false);
    toast.success('Volunteer hour rate updated.');
  };

  const signerName =
    typeof nonprofit?.executive_director_name === 'string' &&
    nonprofit.executive_director_name.trim()
      ? nonprofit.executive_director_name.trim()
      : 'Executive director';

  const maskedAccount = maskStripeAccountId(info.stripeAccountId);
  const payoutSummary = info.payoutsConnected
    ? `Stripe (${maskedAccount ?? 'Connected'}). Change it here; Finances reads it.`
    : 'Connect Stripe below so gifts settle to your bank; Finances reads it.';

  return (
    <div style={{ width: '100%', fontFamily: T.font, paddingBottom: '4rem' }}>
      <SettingsBackButton onClick={onBack} style={{ marginBottom: '1rem' }} />

      <SettingsPanelHeader
        title="Giving"
        description="How people give to you, and what they get back."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        <SettingsGroup
          title="Giving overview"
          description="Public donation posture, receipt defaults, and the volunteer valuation shared with Team, Volunteers."
        >
          <SettingsRow
            first
            label="Donations switch"
            description={
              info.allowDonations
                ? 'On. The Give button shows on the public profile and every ticket page.'
                : 'Off. Turn on below once payouts are connected to show the Give button.'
            }
            control={
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: info.allowDonations ? T.success : T.muted,
                }}
              >
                {info.allowDonations ? 'On' : 'Off'}
              </span>
            }
          />
          <SettingsRow label="Payout account" description={payoutSummary} />
          <SettingsRow
            label="Receipt template"
            description={`Signed by ${signerName}. Phil sends within the hour of every online gift.`}
          />
          <SettingsRow
            label="Volunteer hour rate"
            description={`$${volunteerRate}, the published national rate. Team, Volunteers reads it.`}
            control={
              editingRate ? (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <input
                    type="text"
                    aria-label="Volunteer hour rate"
                    value={volunteerRate}
                    onChange={(e) => setVolunteerRate(e.target.value)}
                    style={{
                      width: 84,
                      padding: '0.35rem 0.55rem',
                      borderRadius: T.radiusField,
                      border: `1px solid ${T.borderStrong}`,
                      background: T.field,
                      color: T.ink,
                      fontFamily: T.font,
                      fontSize: '0.82rem',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveRate()}
                    style={{
                      padding: '0.38rem 0.75rem',
                      borderRadius: T.radiusPill,
                      border: `1px solid ${T.gold}`,
                      background: T.goldSoft,
                      color: T.ink,
                      fontFamily: T.font,
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Save rate
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => setEditingRate(true)}
                  style={{
                    padding: '0.4rem 0.85rem',
                    borderRadius: T.radiusPill,
                    border: `1px solid ${T.borderStrong}`,
                    background: T.card,
                    color: T.ink,
                    fontFamily: T.font,
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: canManage ? 'pointer' : 'not-allowed',
                  }}
                >
                  Change
                </button>
              )
            }
          />
          {rateError && (
            <p role="alert" style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: T.danger }}>
              {rateError}
            </p>
          )}
          <SettingsRow
            label="Suggested amounts"
            description="$25, $50, $100, $250, monthly option on."
          />
        </SettingsGroup>

        <GivingPayoutsSection info={info} canManage={canManage} />
        <GivingLinksSection info={info} canManage={canManage} isDemoMode={isDemoMode} />
        <GivingReceiptsSection info={info} />
      </div>
    </div>
  );
}
