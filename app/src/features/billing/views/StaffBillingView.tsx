import React from 'react';
import { motion } from 'framer-motion';
import {
  CreditCard,
  Receipt,
  BarChart3,
  Cpu,
  Lock,
  Clock,
  Zap,
  Shield,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import WorkspaceBillingMetricsCards from '../components/WorkspaceBillingMetricsCards';
import BillingInvoicesTable from '../billing-page/BillingInvoicesTable';
import type { BillingInvoice } from '../billing-page/billingPageTypes';
import type { WorkspaceBillingSummary } from '../billingUsageTypes';
import { OrgLogo } from '@components/ui';

interface StaffBillingViewProps {
  data: { invoices?: BillingInvoice[] };
  org?: {
    plan_type?: string | null;
    logo_url?: string | null;
    name?: string | null;
    subscription_status?: string | null;
    owner_name?: string | null;
  } | null;
  user?: unknown;
  summary?: WorkspaceBillingSummary | null;
  loadingSummary?: boolean;
  onRefresh?: () => void;
  userRole?: string;
}

/**
 * StaffBillingView: Read-only view of org subscription, billing cycle, and usage.
 * Staff members see the newest five invoices (per D1.4c) without billing portal access.
 */
const RECENT_INVOICES_PREVIEW = 5;

const StaffBillingView = ({
  data,
  org,
  user: _user,
  summary,
  loadingSummary = false,
}: StaffBillingViewProps) => {
  const invoices = data.invoices ?? [];
  const planType = org?.plan_type || 'free';
  const isProMax =
    planType === 'pro_max' || planType === 'verified' || planType === 'verified_partner';
  const planLabel = isProMax
    ? 'Pro Max'
    : planType === 'pro'
      ? 'Pro'
      : planType === 'plus'
        ? 'Plus'
        : 'Standard';
  const planPrice = isProMax
    ? '$250'
    : planType === 'pro'
      ? '$150'
      : planType === 'plus'
        ? '$40'
        : '$0';
  const planColor = isProMax
    ? '#6d28d9'
    : planType === 'pro'
      ? '#18181b'
      : planType === 'plus'
        ? '#854d0e'
        : '#475569';
  const isActive = org?.subscription_status === 'active';
  const statusColor = isActive ? '#166534' : '#854d0e';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        style={s.readOnlyBanner}
      >
        <Lock size={14} color="#1d4ed8" />
        <span>You have read-only access to billing. Contact your admin to make changes.</span>
      </motion.div>

      <div style={s.planCard}>
        <div style={s.planTopRow}>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <OrgLogo
              src={org?.logo_url}
              alt={org?.name ?? 'Organization logo'}
              style={{ width: '40px', height: '40px', borderRadius: '10px', objectFit: 'cover' }}
              fallback={<Shield size={20} color="#854d0e" />}
              fallbackStyle={s.logoFallback}
            />
            <div>
              <div style={s.eyebrow}>Organizational Subscription</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#18181b' }}>
                Mind Light <span style={{ color: planColor }}>{planLabel}</span>
              </div>
              <div style={{ fontSize: '0.8rem', color: '#52525b', fontWeight: 500 }}>
                {org?.name || 'Your Organization'}
              </div>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '1.75rem', fontWeight: 900, color: planColor }}>
              {planPrice}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#52525b', fontWeight: 600 }}>
              billed monthly
            </div>
          </div>
        </div>

        <div style={s.cycleRow}>
          <div>
            <div style={s.metaLabel}>Status</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <div
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: statusColor,
                }}
              />
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: statusColor }}>
                {org?.subscription_status?.toUpperCase() || 'ACTIVE'}
              </span>
            </div>
          </div>
          <div>
            <div style={s.metaLabel}>Billing Admin</div>
            <div style={s.metaValue}>{org?.owner_name || 'Organization Owner'}</div>
          </div>
          <div>
            <div style={s.metaLabel}>Primary Point of View</div>
            <div style={s.metaValue}>Nonprofit Executive</div>
          </div>
        </div>
      </div>

      {summary ? <WorkspaceBillingMetricsCards summary={summary} /> : null}
      {loadingSummary ? (
        <Card>
          <div style={{ fontSize: '0.82rem', color: '#52525b' }}>
            Loading workspace usage summary...
          </div>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="Recent Invoices" icon={Receipt} />
        {invoices.length === 0 ? (
          <div style={s.emptyInvoice}>No invoices found</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <BillingInvoicesTable
              invoices={invoices.slice(0, RECENT_INVOICES_PREVIEW)}
              ariaLabel="Recent organization invoices"
            />
            {invoices.length > RECENT_INVOICES_PREVIEW && (
              <div style={{ fontSize: '0.75rem', color: '#52525b', marginTop: '0.25rem' }}>
                and {invoices.length - RECENT_INVOICES_PREVIEW} more{' '}
                {invoices.length - RECENT_INVOICES_PREVIEW === 1 ? 'invoice' : 'invoices'}; an admin
                sees every invoice from the billing portal
              </div>
            )}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="What's Included" icon={Zap} />
        <div style={s.featuresGrid}>
          {getFeatures(planType).map((feat, i) => (
            <motion.div
              key={feat.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              style={s.featureItem}
            >
              <feat.icon size={16} color={planColor} />
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#18181b' }}>
                {feat.label}
              </span>
            </motion.div>
          ))}
        </div>
      </Card>
    </div>
  );
};

const getFeatures = (plan: string): Array<{ icon: LucideIcon; label: string }> => {
  const base: Array<{ icon: LucideIcon; label: string }> = [
    { icon: Shield, label: 'Map Discovery Listing' },
    { icon: BarChart3, label: 'Browse Grants' },
    { icon: Clock, label: 'Basic Events' },
  ];
  if (plan === 'pro' || plan === 'verified') {
    base.push(
      { icon: TrendingUp, label: 'Financial Intelligence' },
      { icon: Cpu, label: 'Phil AI Assistant' },
      { icon: Zap, label: 'Campaign Management' },
    );
  }
  if (plan === 'verified') {
    base.push(
      { icon: Shield, label: 'Verified Trust Badge' },
      { icon: BarChart3, label: 'Impact Measurement' },
      { icon: CreditCard, label: 'Priority Support' },
    );
  }
  return base;
};

const Card = ({ children }: { children: React.ReactNode }) => (
  <div style={s.cardShell}>{children}</div>
);

const CardHeader = ({ title, icon: Icon }: { title: string; icon?: LucideIcon }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.15rem' }}>
    {Icon && <Icon size={16} color="#854d0e" />}
    <h3 style={{ fontSize: '0.92rem', fontWeight: 800, color: '#18181b', margin: 0 }}>{title}</h3>
  </div>
);

const s: Record<string, React.CSSProperties> = {
  cardShell: {
    background: '#ffffff',
    border: '1px solid rgba(24, 24, 27, 0.08)',
    borderRadius: '20px',
    padding: 'clamp(1.15rem, 2.5vw, 1.5rem)',
  },
  readOnlyBanner: {
    padding: '0.75rem 1.25rem',
    background: 'rgba(29, 78, 216, 0.07)',
    border: '1px solid rgba(29, 78, 216, 0.18)',
    borderRadius: '12px',
    display: 'flex',
    alignItems: 'center',
    gap: '0.6rem',
    fontSize: '0.82rem',
    color: '#1e40af',
    fontWeight: 600,
  },
  planCard: {
    background: '#ffffff',
    border: '1px solid rgba(24, 24, 27, 0.08)',
    borderRadius: '20px',
    padding: 'clamp(1.25rem, 3vw, 2rem)',
  },
  planTopRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: '1rem',
  },
  logoFallback: {
    width: '40px',
    height: '40px',
    background: 'rgba(212,175,55,0.1)',
    borderRadius: '10px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: '0.65rem',
    color: '#52525b',
    fontWeight: 800,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
  },
  cycleRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '1.5rem 2.5rem',
    marginTop: '1.5rem',
    paddingTop: '1.5rem',
    borderTop: '1px solid rgba(24, 24, 27, 0.08)',
  },
  metaLabel: {
    fontSize: '0.65rem',
    color: '#52525b',
    fontWeight: 700,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    marginBottom: '0.3rem',
  },
  metaValue: { fontSize: '0.85rem', fontWeight: 700, color: '#18181b' },
  emptyInvoice: {
    padding: '2rem',
    textAlign: 'center',
    color: '#52525b',
    fontSize: '0.84rem',
    background: '#fafaf7',
    borderRadius: '12px',
  },
  featuresGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))',
    gap: '0.75rem',
  },
  featureItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.65rem 0.75rem',
    background: '#fafaf7',
    borderRadius: '10px',
  },
};

export default StaffBillingView;
