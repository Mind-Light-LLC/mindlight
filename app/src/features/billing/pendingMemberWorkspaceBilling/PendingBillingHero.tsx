import React from 'react';
import { Building2, Sparkles } from 'lucide-react';

import { formatPlanType } from './formatters';
import { OrgLogo } from '@components/ui';

type Org = {
  name: string | null;
  logo_url: string | null;
};

type Props = {
  org: Org;
  effectivePlan: string;
  effectivePlanForLimits: string;
  trialActive: boolean;
  trialEnd: Date | null;
  limitsDifferFromSubscription: boolean;
};

export function PendingBillingHero({
  org,
  effectivePlan,
  effectivePlanForLimits,
  trialActive,
  trialEnd,
  limitsDifferFromSubscription,
}: Props) {
  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          marginBottom: 10,
        }}
      >
        <Sparkles size={16} color="#B8941F" style={{ opacity: 0.9 }} />
        <div
          style={{
            fontSize: '0.62rem',
            fontWeight: 800,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: '#9a7b1a',
          }}
        >
          Organization preview
        </div>
      </div>

      <p
        style={{
          margin: '0 0 1.25rem',
          fontSize: '0.84rem',
          lineHeight: 1.65,
          color: '#475569',
          maxWidth: '52rem',
        }}
      >
        You do not yet have workspace access. This read-only summary shows the organization&apos;s
        subscription tier, entitlements, and <strong>aggregate</strong> product usage. Figures are
        not invoices; they help you understand the workspace you have requested to join.
      </p>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1.1rem',
          marginBottom: '1.35rem',
          padding: '1.1rem 1.15rem',
          borderRadius: 16,
          background:
            'linear-gradient(135deg, rgba(212,175,55,0.09) 0%, rgba(255,255,255,0.65) 50%, rgba(248,250,252,0.9) 100%)',
          border: '1px solid rgba(212, 175, 55, 0.18)',
        }}
      >
        {/* Hotlinked from the org's own site in almost every case, so a dead
            URL falls back to the plate rather than a broken glyph. */}
        <OrgLogo
          src={org.logo_url}
          alt={org.name || 'Organization logo'}
          style={{
            width: 76,
            height: 76,
            borderRadius: 18,
            objectFit: 'cover',
            border: '1px solid rgba(15,23,42,0.08)',
            flexShrink: 0,
            boxShadow: '0 4px 16px rgba(15,23,42,0.08)',
          }}
          fallback={<Building2 size={34} color="#B8941F" />}
          fallbackStyle={{
            width: 76,
            height: 76,
            borderRadius: 18,
            background: 'linear-gradient(145deg, rgba(212,175,55,0.25), rgba(212,175,55,0.08))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            border: '1px solid rgba(212,175,55,0.2)',
          }}
        />
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontWeight: 900,
              fontSize: '1.12rem',
              color: '#0f172a',
              letterSpacing: '-0.02em',
              lineHeight: 1.25,
            }}
          >
            {org.name || 'Organization'}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 8, fontWeight: 600 }}>
            Plan ·{' '}
            <span style={{ color: '#0f172a' }}>
              {formatPlanType(effectivePlan)}
              {trialActive ? ' · trial (Pro entitlements)' : ''}
            </span>
          </div>
          {trialActive && trialEnd ? (
            <div style={{ fontSize: '0.72rem', color: '#a16207', marginTop: 5, fontWeight: 600 }}>
              Trial ends {trialEnd.toLocaleDateString(undefined, { dateStyle: 'medium' })}
            </div>
          ) : null}
          {limitsDifferFromSubscription ? (
            <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 6, lineHeight: 1.45 }}>
              Usage limits and entitlements below follow the{' '}
              <strong style={{ color: '#334155' }}>{formatPlanType(effectivePlanForLimits)}</strong>{' '}
              tier for this workspace (subscription is {formatPlanType(effectivePlan)}).
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
