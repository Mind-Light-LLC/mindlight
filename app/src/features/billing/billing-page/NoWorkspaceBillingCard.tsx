import React from 'react';
import { Link } from 'react-router';
import { ArrowUpRight, Building2 } from 'lucide-react';
import BillingInvoicesTable from './BillingInvoicesTable';
import type { BillingInvoice } from './billingPageTypes';

export interface NoWorkspaceBillingCardProps {
  invoices: BillingInvoice[];
  dashboardHref?: string;
}

const cardStyle: React.CSSProperties = {
  background: '#ffffff',
  border: '1px solid rgba(24, 24, 27, 0.08)',
  borderRadius: '20px',
  padding: 'clamp(1.25rem, 3vw, 1.85rem)',
  boxShadow: '0 4px 20px rgba(24, 24, 27, 0.04)',
  boxSizing: 'border-box',
};

const primaryLinkStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.4rem',
  minHeight: '44px',
  padding: '0.55rem 1.1rem',
  borderRadius: '10px',
  background: '#18181b',
  color: '#ffffff',
  border: '1px solid #18181b',
  fontSize: '0.84rem',
  fontWeight: 700,
  textDecoration: 'none',
  boxSizing: 'border-box',
};

const secondaryLinkStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '0.4rem',
  minHeight: '44px',
  padding: '0.55rem 1.1rem',
  borderRadius: '10px',
  background: '#ffffff',
  color: '#18181b',
  border: '1px solid rgba(24, 24, 27, 0.18)',
  fontSize: '0.84rem',
  fontWeight: 700,
  textDecoration: 'none',
  boxSizing: 'border-box',
};

const NoWorkspaceBillingCard = ({
  invoices,
  dashboardHref = '/dashboard',
}: NoWorkspaceBillingCardProps) => {
  return (
    <section aria-label="Workspace subscription" style={cardStyle}>
      <div
        style={{ display: 'flex', alignItems: 'flex-start', gap: '0.9rem', marginBottom: '1rem' }}
      >
        <div
          style={{
            width: '44px',
            height: '44px',
            flexShrink: 0,
            borderRadius: '12px',
            background: '#fafaf7',
            border: '1px solid rgba(24, 24, 27, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#18181b',
          }}
        >
          <Building2 size={20} />
        </div>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#18181b', margin: 0 }}>
            Workspace Subscription
          </h3>
          <p
            style={{
              fontSize: '0.9rem',
              color: '#52525b',
              margin: '0.35rem 0 0',
              lineHeight: 1.5,
            }}
          >
            No active workspace subscription yet. Mind Light Standard is $0 forever once you connect
            your organization.
          </p>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.65rem',
          marginTop: '1.1rem',
        }}
      >
        <Link to="/onboarding" style={primaryLinkStyle}>
          Find your organization <ArrowUpRight size={15} />
        </Link>
        <Link to={dashboardHref} style={secondaryLinkStyle}>
          Open dashboard
        </Link>
      </div>

      {invoices.length > 0 ? (
        <div style={{ marginTop: '1.5rem' }}>
          <h4
            style={{
              fontSize: '0.85rem',
              fontWeight: 800,
              color: '#18181b',
              margin: '0 0 0.75rem',
            }}
          >
            Personal Invoices
          </h4>
          <BillingInvoicesTable invoices={invoices} ariaLabel="Personal billing invoices" />
        </div>
      ) : null}
    </section>
  );
};

export default NoWorkspaceBillingCard;
