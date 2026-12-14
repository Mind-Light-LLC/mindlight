import React from 'react';
import { Link } from 'react-router';
import { ArrowUpRight, ExternalLink } from 'lucide-react';
import { hasDashboardWorkspace, resolveDashboardUrlFromProfile } from '@lib/auth/personaNavigation';
import { useStripeCheckout } from '@hooks/useStripeCheckout';
import type { PendingMemberOrgBillingSummary } from '../PendingMemberWorkspaceBilling';
import { styles, type BillingBadgeVariant } from './billing-page-styles';
import type { BillingOrganization, BillingProfile, BillingUser } from './billingPageTypes';

export interface AccountOverviewCardProps {
  user: BillingUser;
  profile: BillingProfile;
  userRole: string;
  isPendingMember: boolean;
  orgData: BillingOrganization | null;
  pendingOrgSummary: (PendingMemberOrgBillingSummary & { name?: string | null }) | null;
}

export function formatBillingPlanTier(planType?: string | null): string {
  const normalized = (planType || 'free').toLowerCase().trim();
  if (normalized === 'pro_max' || normalized === 'verified' || normalized === 'verified_partner') {
    return 'Pro Max ($250/mo)';
  }
  if (normalized === 'pro') return 'Pro ($250/mo)';
  if (normalized === 'plus') return 'Plus ($50/mo)';
  if (normalized === 'enterprise') return 'Enterprise (Custom)';
  return 'Standard ($0/mo)';
}

export function resolveRoleStatusMeta(input: {
  isPendingMember: boolean;
  userRole: string;
  userType?: string | null;
}): { label: string; variant: BillingBadgeVariant } {
  if (input.isPendingMember) {
    return { label: 'Verification Pending', variant: 'pending' };
  }
  if (input.userRole === 'admin') {
    return { label: 'Workspace Admin', variant: 'admin' };
  }
  if (input.userRole === 'staff') {
    return { label: 'Team Member', variant: 'staff' };
  }
  if (input.userRole === 'donor' || input.userType === 'donor') {
    return { label: 'Supporter', variant: 'supporter' };
  }
  return { label: 'Account Active', variant: 'active' };
}

function resolveAccountDisplayName(profile: BillingProfile, user: BillingUser): string {
  const fullName = profile?.full_name?.trim();
  if (fullName) return fullName;
  const emailLocal = user.email?.split('@')[0]?.trim();
  if (emailLocal) return emailLocal;
  return 'Account Holder';
}

const cardStyle: React.CSSProperties = {
  background: 'transparent',
  borderTop: '1px solid rgba(22, 20, 17, 0.14)',
  borderRadius: 0,
  padding: '1.35rem 0 0.25rem',
  marginBottom: '1.75rem',
  boxSizing: 'border-box',
};

const metricBoxStyle: React.CSSProperties = {
  padding: '0.15rem 0 0',
  minWidth: 0,
};

const labelStyle: React.CSSProperties = {
  fontSize: '0.7rem',
  fontWeight: 800,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  color: '#52525b',
  marginBottom: '0.35rem',
};

const primaryBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.4rem',
  minHeight: '44px',
  padding: '0.55rem 1.05rem',
  borderRadius: '2px',
  background: '#161411',
  color: '#faf6ea',
  border: '1px solid #161411',
  fontSize: '0.84rem',
  fontWeight: 700,
  textDecoration: 'none',
  cursor: 'pointer',
  fontFamily: '"Manrope", sans-serif',
  boxSizing: 'border-box',
};

const secondaryBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.4rem',
  minHeight: '44px',
  padding: '0.55rem 1.05rem',
  borderRadius: '2px',
  background: 'transparent',
  color: '#161411',
  border: '1px solid rgba(22, 20, 17, 0.16)',
  fontSize: '0.84rem',
  fontWeight: 700,
  textDecoration: 'none',
  cursor: 'pointer',
  fontFamily: '"Manrope", sans-serif',
  boxSizing: 'border-box',
};

const AccountOverviewCard = ({
  user,
  profile,
  userRole,
  isPendingMember,
  orgData,
  pendingOrgSummary,
}: AccountOverviewCardProps) => {
  const { openBillingPortal, isRedirecting } = useStripeCheckout(orgData?.id);

  const accountName = resolveAccountDisplayName(profile, user);
  const accountEmail = user.email?.trim() || profile?.email?.trim() || 'Signed-in account';
  const roleStatus = resolveRoleStatusMeta({
    isPendingMember,
    userRole,
    userType: profile?.user_type,
  });

  const linkedOrgName =
    orgData?.name?.trim() ||
    pendingOrgSummary?.org?.name?.trim() ||
    pendingOrgSummary?.name?.trim() ||
    'No organization workspace connected';
  const hasConnectedOrg = Boolean(
    orgData?.id ||
    orgData?.name?.trim() ||
    isPendingMember ||
    pendingOrgSummary?.org?.id ||
    pendingOrgSummary?.name?.trim() ||
    hasDashboardWorkspace(profile),
  );

  const orgEin = orgData?.ein?.trim() || null;
  const planTierLabel = formatBillingPlanTier(
    orgData?.plan_type ?? pendingOrgSummary?.org?.plan_type ?? null,
  );

  const dashboardHref = resolveDashboardUrlFromProfile(
    profile
      ? { ...profile, nonprofit_id: profile.nonprofit_id ?? orgData?.id ?? null }
      : orgData?.id
        ? { nonprofit_id: orgData.id }
        : null,
  );

  const canManageStripe = userRole === 'admin' && Boolean(orgData?.stripe_customer_id);

  return (
    <section aria-label="Account overview" style={cardStyle}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '0.85rem',
          marginBottom: '1.15rem',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <h2
            style={{
              fontFamily: '"Fraunces", Georgia, serif',
              fontSize: '1.65rem',
              fontWeight: 500,
              color: '#161411',
              margin: 0,
              letterSpacing: '-0.02em',
              wordBreak: 'break-word',
            }}
          >
            {accountName}
          </h2>
          <p
            style={{
              fontSize: '0.9rem',
              color: '#4f483e',
              margin: '0.3rem 0 0',
              wordBreak: 'break-all',
            }}
          >
            {accountEmail}
          </p>
          <p style={{ ...styles.roleBadge(roleStatus.variant), margin: '0.35rem 0 0' }}>
            {roleStatus.label}
          </p>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))',
          gap: '0.85rem',
          marginBottom: '1.15rem',
        }}
      >
        <div style={metricBoxStyle}>
          <div style={labelStyle}>Organization</div>
          <div
            style={{
              fontFamily: '"Fraunces", Georgia, serif',
              fontSize: '1.15rem',
              fontWeight: 500,
              color: '#161411',
              wordBreak: 'break-word',
            }}
          >
            {linkedOrgName}
          </div>
          {orgEin ? (
            <div style={{ fontSize: '0.76rem', color: '#52525b', marginTop: '0.25rem' }}>
              EIN {orgEin}
            </div>
          ) : null}
        </div>

        <div style={metricBoxStyle}>
          <div style={labelStyle}>Plan</div>
          <div
            style={{
              fontFamily: '"Fraunces", Georgia, serif',
              fontSize: '1.15rem',
              fontWeight: 500,
              color: '#161411',
            }}
          >
            {planTierLabel}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#52525b', marginTop: '0.25rem' }}>
            {hasConnectedOrg
              ? 'Unlimited team members · shared Phil capacity'
              : 'Standard $0/mo activates when an org connects'}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
        {hasConnectedOrg ? (
          <Link to={dashboardHref} style={primaryBtnStyle}>
            Open dashboard <ArrowUpRight size={15} />
          </Link>
        ) : (
          <Link to="/onboarding" style={primaryBtnStyle}>
            Connect your nonprofit <ArrowUpRight size={15} />
          </Link>
        )}

        {canManageStripe ? (
          <button
            type="button"
            onClick={() => void openBillingPortal()}
            disabled={isRedirecting}
            style={{ ...secondaryBtnStyle, opacity: isRedirecting ? 0.65 : 1 }}
          >
            {isRedirecting ? (
              'Opening Stripe...'
            ) : (
              <>
                Manage billing in Stripe <ExternalLink size={14} />
              </>
            )}
          </button>
        ) : null}
      </div>
    </section>
  );
};

export default AccountOverviewCard;
