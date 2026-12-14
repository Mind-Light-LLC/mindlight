import React from 'react';
import { Link, useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, ArrowUpRight, Home, Loader2, LogOut, RefreshCw } from 'lucide-react';

import { signOutAuth } from '@api/domains/auth';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { resolveDashboardUrlFromProfile } from '@lib/auth/personaNavigation';
import { styles } from './billing-page/billing-page-styles';
import BillingAuthRequired from './billing-page/BillingAuthRequired';
import BillingContent from './billing-page/BillingContent';
import { useBillingPageData } from './billing-page/useBillingPageData';
import type { BillingProfile, BillingUser } from './billing-page/billingPageTypes';

/**
 * Standalone My Billing screen at `/billing`.
 * Shows account details, linked organization & role, plan & Phil usage capacity,
 * payment methods / Stripe portal controls, and invoices or giving history.
 */
const BillingPage = () => {
  const { user: rawUser } = useAuth();
  const { profile: rawProfile } = useProfile();
  const navigate = useNavigate();

  const user = (rawUser as BillingUser | null) ?? null;
  const profile = (rawProfile as BillingProfile) ?? null;

  const {
    orgData,
    effectiveUserRole,
    billingData,
    isPendingMember,
    pendingOrgSummary,
    pendingSummaryLoading,
    pendingSummaryError,
    workspaceBillingSummary,
    workspaceSummaryLoading,
    workspaceSummaryError,
    isGlobalLoading,
    globalError,
    handleRefresh,
  } = useBillingPageData(user, profile);

  const handleLogout = async (): Promise<void> => {
    try {
      await signOutAuth();
    } catch {
      // Network sign-out is best-effort; local session clear and redirect still proceed.
    }
    try {
      Object.keys(localStorage)
        .filter((key) => key.startsWith('sb-'))
        .forEach((key) => localStorage.removeItem(key));
    } catch {
      // Storage may be restricted in private browsing contexts.
    }
    window.location.assign('/');
  };

  if (!user) {
    return <BillingAuthRequired navigate={navigate} />;
  }

  const dashboardHref = resolveDashboardUrlFromProfile(profile);

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <nav aria-label="Billing navigation" style={styles.topBar}>
          <div style={styles.topBarGroup}>
            <Link to="/" style={styles.topBarLink}>
              <Home size={15} /> Home
            </Link>
            <Link to={dashboardHref} style={styles.topBarPrimaryLink}>
              Open dashboard <ArrowUpRight size={15} />
            </Link>
          </div>

          <button type="button" onClick={() => void handleLogout()} style={styles.logoutBtn}>
            <LogOut size={15} /> Log out
          </button>
        </nav>

        <header style={styles.header}>
          <div style={styles.headerContent}>
            <div style={styles.headerLeft}>
              <div>
                <p
                  style={{
                    margin: '0 0 0.45rem',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: '#6b6358',
                  }}
                >
                  Account
                </p>
                <h1 style={styles.title}>My Billing</h1>
                <p style={styles.subtitle}>
                  Account details, workspace plan, usage capacity, and billing history.
                </p>
              </div>
            </div>
          </div>
        </header>

        <main>
          <AnimatePresence mode="wait">
            {isGlobalLoading ? (
              <motion.div
                key="loading"
                role="status"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                style={styles.loadingState}
              >
                <Loader2
                  size={32}
                  color="#854d0e"
                  style={{ animation: 'spin 1s linear infinite' }}
                />
                <p style={styles.loadingText}>Loading billing data...</p>
              </motion.div>
            ) : globalError ? (
              <motion.div
                key="error"
                role="alert"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                style={styles.errorState}
              >
                <AlertCircle size={40} color="#dc2626" />
                <p style={styles.errorTitle}>Connection Issue</p>
                <p style={styles.errorText}>{globalError}</p>
                <button type="button" onClick={handleRefresh} style={styles.retryBtn}>
                  <RefreshCw size={14} /> Retry
                </button>
              </motion.div>
            ) : (
              <BillingContent
                isPendingMember={isPendingMember}
                pendingOrgSummary={pendingOrgSummary}
                pendingSummaryLoading={pendingSummaryLoading}
                pendingSummaryError={pendingSummaryError}
                userRole={effectiveUserRole}
                profile={profile}
                billingData={billingData}
                user={user}
                orgData={orgData}
                workspaceBillingSummary={workspaceBillingSummary}
                workspaceSummaryLoading={workspaceSummaryLoading}
                workspaceSummaryError={workspaceSummaryError}
                handleRefresh={handleRefresh}
              />
            )}
          </AnimatePresence>
        </main>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
};

export default BillingPage;
