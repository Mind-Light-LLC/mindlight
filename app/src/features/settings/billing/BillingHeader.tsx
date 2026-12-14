import React from 'react';
import { ShieldCheck, ExternalLink } from 'lucide-react';
import { SETTINGS_THEME as T } from '../shell';
import { PLAN_LABEL, normalizePlanTier } from './planCatalog';
import { OrgLogo } from '@components/ui';
import { resolveOrgLogoUrl } from '@lib/orgLogoUrl';

export type BillingHeaderProps = {
  nonprofit: Record<string, unknown>;
  /** Raw plan_type (may be an entitlement alias like `verified`). */
  planTier: string;
  onManage: () => void;
  isRedirecting: boolean;
};

/**
 * Workspace identity row for the Billing panel: the org's own logo (or its
 * initial), the plan it is on, an "Admins only" marker, and the Stripe portal
 * entry point for paid plans.
 */
export const BillingHeader: React.FC<BillingHeaderProps> = ({
  nonprofit,
  planTier,
  onManage,
  isRedirecting,
}) => {
  const name =
    typeof nonprofit.name === 'string' && nonprofit.name.trim() ? nonprofit.name : 'Your workspace';
  const logoUrl = resolveOrgLogoUrl(nonprofit);
  const label = PLAN_LABEL[planTier] || PLAN_LABEL[normalizePlanTier(planTier)] || 'Standard';
  const paid = normalizePlanTier(planTier) !== 'free';

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        flexWrap: 'wrap',
        fontFamily: T.font,
      }}
    >
      <span
        aria-hidden={logoUrl ? undefined : true}
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: T.goldSoft,
          color: T.gold,
          border: `1px solid ${T.borderSubtle}`,
          fontSize: '1.05rem',
          fontWeight: 700,
          overflow: 'hidden',
        }}
      >
        {/* Hotlinked from the org's own site in almost every case, so a dead
            URL falls back to the monogram rather than a broken glyph. */}
        <OrgLogo
          src={logoUrl}
          name={name}
          alt={`${name} logo`}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.95rem',
            fontWeight: 700,
            color: T.ink,
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {name}
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              borderRadius: 9999,
              padding: '0.15rem 0.6rem',
              fontSize: '0.68rem',
              fontWeight: 700,
              background: T.goldSoft,
              color: T.gold,
              flexShrink: 0,
            }}
          >
            <ShieldCheck size={11} aria-hidden /> Admins only
          </span>
        </div>
        <div style={{ fontSize: '0.76rem', color: T.muted, marginTop: 2 }}>
          Workspace on the {label} plan, billed to this organization. Team members can see usage;
          only admins can make changes.
        </div>
      </div>
      {paid && (
        <button
          type="button"
          onClick={onManage}
          disabled={isRedirecting}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            background: T.card,
            border: `1px solid ${T.borderStrong}`,
            padding: '0.5rem 0.9rem',
            borderRadius: 9999,
            fontSize: '0.76rem',
            fontWeight: 700,
            color: T.ink,
            cursor: isRedirecting ? 'default' : 'pointer',
            opacity: isRedirecting ? 0.7 : 1,
            flexShrink: 0,
          }}
        >
          <ExternalLink size={13} aria-hidden /> Manage on Stripe
        </button>
      )}
    </div>
  );
};
