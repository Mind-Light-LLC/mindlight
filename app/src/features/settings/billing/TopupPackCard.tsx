import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { financialsCheckoutApi, type TopupPackUsd } from '@api/domains/financialsCheckout';
import { SettingsSection, SETTINGS_THEME as T } from '../shell';

export type TopupPackCardProps = {
  nonprofitId?: string;
  isAdmin: boolean;
};

type PackSpec = {
  usd: TopupPackUsd;
  label: string;
  capacityLabel: string;
};

const TOPUP_PACKS: ReadonlyArray<PackSpec> = [
  { usd: 20, label: '$20 pack', capacityLabel: '+50% of a Standard monthly allowance' },
  { usd: 50, label: '$50 pack', capacityLabel: '+1.25x a Plus monthly allowance' },
  { usd: 100, label: '$100 pack', capacityLabel: '+2.5x a Plus monthly allowance' },
];

/**
 * One-time rollover Phil usage packs ($20 / $50 / $100).
 *
 * Credits draw down only after the organization's monthly base capacity is
 * reached and carry forward across billing cycles until used.
 */
export const TopupPackCard: React.FC<TopupPackCardProps> = ({ nonprofitId, isAdmin }) => {
  const [loadingUsd, setLoadingUsd] = useState<TopupPackUsd | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleBuyPack = async (packUsd: TopupPackUsd) => {
    if (!nonprofitId || !isAdmin || loadingUsd !== null) return;
    setErrorMessage(null);
    setLoadingUsd(packUsd);
    try {
      const returnUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
      const { data, error } = await financialsCheckoutApi.createTopupCheckout({
        nonprofitId,
        packUsd,
        returnUrl,
      });
      const checkoutUrl =
        data && typeof data === 'object' && 'url' in data && typeof data.url === 'string'
          ? data.url
          : null;
      if (error || !checkoutUrl) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Unable to start usage pack checkout right now. Please try again.';
        setErrorMessage(msg);
        return;
      }
      window.location.assign(checkoutUrl);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to start usage pack checkout right now. Please try again.',
      );
    } finally {
      setLoadingUsd(null);
    }
  };

  return (
    <SettingsSection
      title="Phil usage packs"
      description="One-time packs add shared Phil capacity immediately and roll over across months until used."
      bare
    >
      <div
        style={{
          border: `1px solid ${T.borderSubtle}`,
          borderRadius: T.radiusGroup,
          background: T.card,
          padding: '1.1rem 1.2rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
          fontFamily: T.font,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
            gap: '0.75rem',
          }}
        >
          {TOPUP_PACKS.map((pack) => {
            const isBusy = loadingUsd === pack.usd;
            const disabled = !isAdmin || !nonprofitId || loadingUsd !== null;
            return (
              <div
                key={pack.usd}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.65rem',
                  padding: '0.9rem 1rem',
                  borderRadius: T.radiusField,
                  border: `1px solid ${T.borderSubtle}`,
                  background: T.field,
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.4rem',
                    }}
                  >
                    <span style={{ fontSize: '0.95rem', fontWeight: 700, color: T.ink }}>
                      {pack.label}
                    </span>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: T.muted,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                      }}
                    >
                      Rollover
                    </span>
                  </div>
                  <div
                    style={{ fontSize: '0.75rem', color: T.muted, marginTop: 4, lineHeight: 1.4 }}
                  >
                    {pack.capacityLabel}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleBuyPack(pack.usd)}
                  disabled={disabled}
                  aria-busy={isBusy}
                  title={
                    !isAdmin ? 'Only workspace admins can purchase Phil usage packs' : undefined
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.35rem',
                    minHeight: 44,
                    padding: '0.45rem 0.85rem',
                    borderRadius: T.radiusPill,
                    border: `1px solid ${disabled ? T.borderSubtle : T.borderStrong}`,
                    background: T.card,
                    color: disabled ? T.muted : T.ink,
                    fontFamily: T.font,
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: disabled ? 'default' : 'pointer',
                  }}
                >
                  {isBusy ? (
                    'Opening Stripe...'
                  ) : (
                    <>
                      <Sparkles size={13} aria-hidden /> Add ${pack.usd} pack
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div style={{ fontSize: '0.74rem', color: T.muted, lineHeight: 1.45 }}>
          {isAdmin
            ? 'Monthly plan capacity is always used first; rollover packs only draw down when your team goes past the monthly limit.'
            : 'Workspace admins can add one-time rollover usage packs whenever your team needs extra capacity.'}
        </div>

        {errorMessage && (
          <div role="alert" style={{ fontSize: '0.76rem', fontWeight: 600, color: T.danger }}>
            {errorMessage}
          </div>
        )}
      </div>
    </SettingsSection>
  );
};
