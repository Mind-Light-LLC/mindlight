import React, { lazy, Suspense } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { resolveDashboardUrlFromProfile } from '@lib/auth/personaNavigation';

import type { PendingMemberOrgBillingSummary } from '../PendingMemberWorkspaceBilling';
import type { WorkspaceBillingSummary } from '../billingUsageTypes';
import AccountOverviewCard from './AccountOverviewCard';
import NoWorkspaceBillingCard from './NoWorkspaceBillingCard';
import type {
  BillingOrganization,
  BillingProfile,
  BillingRecordsData,
  BillingUser,
} from './billingPageTypes';

// eslint-disable-next-line no-restricted-syntax -- split role-specific billing views so each viewer downloads only its own role chunk.
const LazyDonorBillingView = lazy(() => import('../views/DonorBillingView'));
// eslint-disable-next-line no-restricted-syntax -- split role-specific billing views so each viewer downloads only its own role chunk.
const LazyAdminBillingView = lazy(() => import('../views/AdminBillingView'));
// eslint-disable-next-line no-restricted-syntax -- split role-specific billing views so each viewer downloads only its own role chunk.
const LazyStaffBillingView = lazy(() => import('../views/StaffBillingView'));
// eslint-disable-next-line no-restricted-syntax -- split role-specific billing views so each viewer downloads only its own role chunk.
const LazyPendingMemberWorkspaceBilling = lazy(() => import('../PendingMemberWorkspaceBilling'));

export interface BillingContentProps {
  isPendingMember: boolean;
  pendingOrgSummary: (PendingMemberOrgBillingSummary & { name?: string | null }) | null;
  pendingSummaryLoading: boolean;
  pendingSummaryError: string | null;
  userRole: string;
  profile: BillingProfile;
  billingData: BillingRecordsData;
  user: BillingUser;
  orgData: BillingOrganization | null;
  workspaceBillingSummary: WorkspaceBillingSummary | null;
  workspaceSummaryLoading: boolean;
  workspaceSummaryError: string | null;
  handleRefresh: () => void;
}

const statusCardStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.65rem',
  marginBottom: '1.25rem',
  padding: '1rem 1.25rem',
  borderRadius: 16,
  border: '1px solid rgba(161, 98, 7, 0.25)',
  background: '#fafaf7',
  fontSize: '0.84rem',
  color: '#52525b',
};

const BillingContent = ({
  isPendingMember,
  pendingOrgSummary,
  pendingSummaryLoading,
  pendingSummaryError,
  userRole,
  profile,
  billingData,
  user,
  orgData,
  workspaceBillingSummary,
  workspaceSummaryLoading,
  workspaceSummaryError,
  handleRefresh,
}: BillingContentProps) => {
  const showAdminView = !isPendingMember && userRole === 'admin' && orgData !== null;
  const showStaffView = !isPendingMember && userRole === 'staff' && orgData !== null;
  const showDonorView =
    !isPendingMember &&
    (userRole === 'donor' || profile?.user_type === 'donor') &&
    !['admin', 'staff'].includes(userRole);
  const showNoWorkspaceCard =
    !isPendingMember && !showAdminView && !showStaffView && !showDonorView;

  const dashboardHref = resolveDashboardUrlFromProfile(profile);

  return (
    <motion.div
      key="content"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
    >
      <AccountOverviewCard
        user={user}
        profile={profile}
        userRole={userRole}
        isPendingMember={isPendingMember}
        orgData={orgData}
        pendingOrgSummary={pendingOrgSummary}
      />

      {isPendingMember && !pendingOrgSummary && pendingSummaryLoading ? (
        <div role="status" style={statusCardStyle}>
          <Loader2
            size={20}
            color="#854d0e"
            style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }}
          />
          Loading workspace details...
        </div>
      ) : null}

      {isPendingMember && !pendingOrgSummary && !pendingSummaryLoading && pendingSummaryError ? (
        <div
          role="alert"
          style={{
            marginBottom: '1.25rem',
            padding: '1rem 1.25rem',
            borderRadius: 16,
            border: '1px solid rgba(239, 68, 68, 0.25)',
            background: 'rgba(254, 242, 242, 0.9)',
            fontSize: '0.84rem',
            color: '#991b1b',
          }}
        >
          {pendingSummaryError}
        </div>
      ) : null}

      {workspaceSummaryError && (showAdminView || showStaffView) ? (
        <div
          role="alert"
          style={{
            marginBottom: '1.25rem',
            padding: '1rem 1.25rem',
            borderRadius: 16,
            border: '1px solid rgba(239, 68, 68, 0.22)',
            background: 'rgba(254, 242, 242, 0.85)',
            fontSize: '0.82rem',
            color: '#991b1b',
          }}
        >
          {workspaceSummaryError}
        </div>
      ) : null}

      <Suspense
        fallback={
          <div role="status" style={statusCardStyle}>
            <Loader2
              size={20}
              color="#854d0e"
              style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }}
            />
            Loading billing view...
          </div>
        }
      >
        {isPendingMember && pendingOrgSummary ? (
          <LazyPendingMemberWorkspaceBilling summary={pendingOrgSummary} />
        ) : null}

        {showDonorView ? (
          <LazyDonorBillingView data={billingData} user={user} onRefresh={handleRefresh} />
        ) : null}

        {showStaffView ? (
          <LazyStaffBillingView
            data={billingData}
            org={orgData}
            summary={workspaceBillingSummary}
            user={user}
            onRefresh={handleRefresh}
            userRole={userRole}
            loadingSummary={workspaceSummaryLoading}
          />
        ) : null}

        {showAdminView ? (
          <LazyAdminBillingView
            data={billingData}
            org={orgData}
            summary={workspaceBillingSummary}
            user={user}
            onRefresh={handleRefresh}
            userRole={userRole}
            loadingSummary={workspaceSummaryLoading}
          />
        ) : null}
      </Suspense>

      {showNoWorkspaceCard ? (
        <NoWorkspaceBillingCard invoices={billingData.invoices} dashboardHref={dashboardHref} />
      ) : null}
    </motion.div>
  );
};

export default BillingContent;
