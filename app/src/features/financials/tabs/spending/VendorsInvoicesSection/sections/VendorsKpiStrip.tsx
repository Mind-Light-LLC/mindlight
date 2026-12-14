import React from 'react';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';

import type { ApprovalMoneySummary } from '../../../../approvals/approvalMoney';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../../theme/financialGlassTheme';
export interface VendorsKpiStripProps {
  totalPending: ApprovalMoneySummary;
  totalOverdue: ApprovalMoneySummary;
  totalPaidThisMonth: ApprovalMoneySummary;
  pendingInvoiceCount: number;
  vendorCount: number;
}

const VendorsKpiStrip = ({
  totalPending,
  totalOverdue,
  totalPaidThisMonth,
  pendingInvoiceCount,
  vendorCount,
}: VendorsKpiStripProps) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
    <div
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: '1px solid rgba(0,0,0,0.06)',
        borderRadius: '20px',
        padding: '1.5rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '0.75rem',
        }}
      >
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'rgba(245,158,11,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Clock size={20} color="#f59e0b" />
        </div>
      </div>
      <div
        style={{
          fontSize: '0.78rem',
          color: 'var(--ml-color-text-muted, #888)',
          fontWeight: '600',
          marginBottom: '0.3rem',
        }}
      >
        Pending Bills
      </div>
      <div
        style={{
          fontSize: '1.5rem',
          fontWeight: '800',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
        }}
      >
        {totalPending.label}
      </div>
      <div
        style={{
          fontSize: '0.7rem',
          color: 'var(--ml-color-text-muted, #888)',
          marginTop: '0.3rem',
        }}
      >
        {pendingInvoiceCount} invoices awaiting payment
      </div>
    </div>

    <div
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border:
          totalOverdue.count > 0 ? '1px solid rgba(239,68,68,0.2)' : '1px solid rgba(0,0,0,0.06)',
        borderRadius: '20px',
        padding: '1.5rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '0.75rem',
        }}
      >
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: totalOverdue.count > 0 ? 'rgba(239,68,68,0.08)' : 'rgba(136,136,136,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AlertCircle
            size={20}
            color={totalOverdue.count > 0 ? '#ef4444' : 'var(--ml-color-border-subtle, #888)'}
          />
        </div>
      </div>
      <div
        style={{
          fontSize: '0.78rem',
          color:
            totalOverdue.count > 0
              ? 'var(--ml-color-danger, #ef4444)'
              : 'var(--ml-color-text-muted, #888)',
          fontWeight: '600',
          marginBottom: '0.3rem',
        }}
      >
        Overdue
      </div>
      <div
        style={{
          fontSize: '1.5rem',
          fontWeight: '800',
          color: totalOverdue.count > 0 ? 'var(--ml-color-danger, #ef4444)' : '#1a1a1a',
        }}
      >
        {totalOverdue.label}
      </div>
      <div
        style={{
          fontSize: '0.7rem',
          color:
            totalOverdue.count > 0
              ? 'var(--ml-color-danger, #ef4444)'
              : 'var(--ml-color-text-muted, #888)',
          marginTop: '0.3rem',
        }}
      >
        {totalOverdue.count > 0 ? 'Action needed' : 'No overdue bills'}
      </div>
    </div>

    <div
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: '1px solid rgba(0,0,0,0.06)',
        borderRadius: '20px',
        padding: '1.5rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '0.75rem',
        }}
      >
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'rgba(34, 197, 94,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <CheckCircle2 size={20} color="#22c55e" />
        </div>
      </div>
      <div
        style={{
          fontSize: '0.78rem',
          color: 'var(--ml-color-text-muted, #888)',
          fontWeight: '600',
          marginBottom: '0.3rem',
        }}
      >
        Paid This Month
      </div>
      <div
        style={{
          fontSize: '1.5rem',
          fontWeight: '800',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
        }}
      >
        {totalPaidThisMonth.label}
      </div>
      <div
        style={{
          fontSize: '0.7rem',
          color: 'var(--ml-color-text-muted, #888)',
          marginTop: '0.3rem',
        }}
      >
        {vendorCount} active vendors
      </div>
    </div>
  </div>
);

export default VendorsKpiStrip;
