import React from 'react';

export type BillingBadgeVariant = 'admin' | 'staff' | 'pending' | 'supporter' | 'active';

export const styles: {
  page: React.CSSProperties;
  container: React.CSSProperties;
  topBar: React.CSSProperties;
  topBarGroup: React.CSSProperties;
  topBarLink: React.CSSProperties;
  topBarPrimaryLink: React.CSSProperties;
  logoutBtn: React.CSSProperties;
  header: React.CSSProperties;
  headerContent: React.CSSProperties;
  headerLeft: React.CSSProperties;
  headerIcon: React.CSSProperties;
  title: React.CSSProperties;
  subtitle: React.CSSProperties;
  roleBadge: (variant: BillingBadgeVariant) => React.CSSProperties;
  loadingState: React.CSSProperties;
  loadingText: React.CSSProperties;
  errorState: React.CSSProperties;
  errorTitle: React.CSSProperties;
  errorText: React.CSSProperties;
  retryBtn: React.CSSProperties;
  authRequired: React.CSSProperties;
  authText: React.CSSProperties;
  loginBtn: React.CSSProperties;
  loginSecondaryLink: React.CSSProperties;
} = {
  page: {
    minHeight: '100vh',
    background: '#FAF6EA',
    color: '#161411',
    fontFamily: '"Manrope", sans-serif',
    padding: 'clamp(1rem, 3vw, 2rem)',
    boxSizing: 'border-box',
    overflowX: 'hidden',
  },
  container: {
    maxWidth: '1100px',
    width: '100%',
    margin: '0 auto',
    paddingTop: '0.5rem',
    boxSizing: 'border-box',
  },
  topBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '0.65rem',
    marginBottom: '1.5rem',
  },
  topBarGroup: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '0.5rem',
  },
  topBarLink: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.4rem',
    minHeight: '44px',
    padding: '0.5rem 0.95rem',
    borderRadius: '2px',
    border: '1px solid rgba(22, 20, 17, 0.16)',
    background: 'transparent',
    color: '#161411',
    fontWeight: 600,
    fontSize: '0.84rem',
    textDecoration: 'none',
    boxSizing: 'border-box',
  },
  topBarPrimaryLink: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.4rem',
    minHeight: '44px',
    padding: '0.5rem 1rem',
    borderRadius: '2px',
    border: '1px solid #161411',
    background: '#161411',
    color: '#FAF6EA',
    fontWeight: 600,
    fontSize: '0.84rem',
    textDecoration: 'none',
    boxSizing: 'border-box',
  },
  logoutBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.4rem',
    minHeight: '44px',
    padding: '0.5rem 0.95rem',
    borderRadius: '2px',
    border: '1px solid rgba(22, 20, 17, 0.16)',
    background: 'transparent',
    color: '#161411',
    fontWeight: 600,
    fontSize: '0.84rem',
    cursor: 'pointer',
    fontFamily: '"Manrope", sans-serif',
    boxSizing: 'border-box',
  },
  header: {
    marginBottom: '1.75rem',
  },
  headerContent: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: '1rem',
  },
  headerLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.9rem',
    minWidth: 0,
  },
  headerIcon: {
    width: '48px',
    height: '48px',
    flexShrink: 0,
    borderRadius: '14px',
    background: 'linear-gradient(135deg, #D4AF37, #B8962E)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 16px rgba(212,175,55,0.22)',
  },
  title: {
    fontFamily: '"Fraunces", Georgia, serif',
    fontSize: 'clamp(2.2rem, 4vw, 3.1rem)',
    fontWeight: 400,
    color: '#161411',
    margin: 0,
    letterSpacing: '-0.03em',
    lineHeight: 1.05,
  },
  subtitle: {
    fontSize: '0.95rem',
    color: '#4f483e',
    margin: '0.55rem 0 0',
    fontWeight: 400,
    lineHeight: 1.5,
  },
  roleBadge: () => ({
    padding: 0,
    borderRadius: 0,
    background: 'transparent',
    border: 0,
    color: '#6b6358',
    fontSize: '0.82rem',
    fontWeight: 500,
    letterSpacing: '0.01em',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
  }),
  loadingState: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '40vh',
  },
  loadingText: {
    color: '#52525b',
    fontSize: '0.88rem',
    fontWeight: 600,
    marginTop: '1rem',
  },
  errorState: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '40vh',
    padding: '1rem',
  },
  errorTitle: {
    color: '#18181b',
    fontWeight: 700,
    margin: '1rem 0 0.5rem',
    fontSize: '1rem',
  },
  errorText: {
    color: '#52525b',
    fontSize: '0.88rem',
    maxWidth: '340px',
    textAlign: 'center',
    margin: 0,
    lineHeight: 1.5,
  },
  retryBtn: {
    marginTop: '1.25rem',
    minHeight: '44px',
    padding: '0.6rem 1.5rem',
    background: '#161411',
    color: '#faf6ea',
    border: '1px solid #161411',
    borderRadius: '2px',
    fontWeight: 600,
    fontSize: '0.84rem',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    fontFamily: '"Manrope", sans-serif',
  },
  authRequired: {
    minHeight: '100vh',
    padding: 'clamp(1rem, 3vw, 2rem)',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#FAF6EA',
    gap: '0.85rem',
    fontFamily: '"Manrope", sans-serif',
  },
  authText: {
    color: '#161411',
    fontFamily: '"Fraunces", Georgia, serif',
    fontSize: '1.65rem',
    fontWeight: 400,
    margin: 0,
    textAlign: 'center',
  },
  loginBtn: {
    minHeight: '44px',
    padding: '0.7rem 1.75rem',
    background: '#161411',
    color: '#faf6ea',
    border: '1px solid #161411',
    borderRadius: '2px',
    fontWeight: 600,
    fontSize: '0.86rem',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    textDecoration: 'none',
    fontFamily: '"Manrope", sans-serif',
    boxSizing: 'border-box',
  },
  loginSecondaryLink: {
    minHeight: '44px',
    padding: '0.7rem 1.75rem',
    background: 'transparent',
    color: '#161411',
    border: '1px solid rgba(22, 20, 17, 0.16)',
    borderRadius: '2px',
    fontWeight: 600,
    fontSize: '0.86rem',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    textDecoration: 'none',
    fontFamily: '"Manrope", sans-serif',
    boxSizing: 'border-box',
  },
};
