import React from 'react';
import { FileText, Search } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';

import InvoiceRow from '../components/InvoiceRow';
import { INVOICE_STATUSES } from '../constants';
import type { InvoiceRowModel } from '../components/InvoiceRow';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../../theme/financialGlassTheme';
export interface InvoicesSectionProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  filterStatus: string;
  onFilterStatusChange: (value: string) => void;
  filteredInvoices: InvoiceRowModel[];
  matchLabelByInvoiceId: Map<string, string>;
  actionInvoiceId: string | null;
  onLifecycleAction: (invoice: InvoiceRowModel, nextStatus: string) => void;
  onReview: (invoice: InvoiceRowModel) => void;
  vendorScoped?: boolean;
}

const InvoicesSection = ({
  searchQuery,
  onSearchChange,
  filterStatus,
  onFilterStatusChange,
  filteredInvoices,
  matchLabelByInvoiceId,
  actionInvoiceId,
  onLifecycleAction,
  onReview,
  vendorScoped,
}: InvoicesSectionProps) => (
  <div
    style={{
      background: FINANCIAL_NEUTRAL_SURFACE.background,
      border: '1px solid rgba(0,0,0,0.06)',
      borderRadius: '24px',
      padding: '1.5rem 1.75rem',
    }}
  >
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1.25rem',
        gap: '1rem',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '14px',
            background: 'rgba(59,130,246,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <FileText size={22} color="#22c55e" />
        </div>
        <div>
          <h3
            style={{
              fontSize: '1.1rem',
              fontWeight: '800',
              margin: 0,
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            Invoices
          </h3>
          <p
            style={{
              fontSize: '0.8rem',
              color: 'var(--ml-color-text-muted, #888)',
              margin: '0.15rem 0 0 0',
            }}
          >
            {vendorScoped
              ? 'Lifecycle for this vendor: draft to pending to approved; paid via Inbox match'
              : 'Draft to pending to approved; paid via Inbox match'}
          </p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            border: '1px solid rgba(0,0,0,0.06)',
            borderRadius: '10px',
            padding: '0 0.75rem',
            height: '36px',
          }}
        >
          <Search size={14} color="var(--ml-color-border-subtle, #bbb)" />
          <input
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search invoices..."
            style={{
              background: 'none',
              border: 'none',
              outline: 'none',
              fontSize: '0.78rem',
              fontWeight: '500',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              width: '140px',
              fontFamily: 'inherit',
            }}
          />
        </div>
        <CustomSelect
          variant="inline"
          value={filterStatus}
          onChange={(e) => onFilterStatusChange(e.target.value)}
        >
          <option value="all">All Statuses</option>
          {Object.entries(INVOICE_STATUSES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </CustomSelect>
      </div>
    </div>

    {filteredInvoices.length > 0 ? (
      <div
        style={{
          borderRadius: '16px',
          overflow: 'auto',
          border: '1px solid rgba(0,0,0,0.06)',
          maxHeight: 420,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.4fr 1.6fr 0.9fr 1.1fr 1fr 1.2fr',
            gap: '0.75rem',
            padding: '0.75rem 1.25rem',
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            fontSize: '0.68rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-muted, #999)',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            position: 'sticky',
            top: 0,
            zIndex: 1,
          }}
        >
          <span>Vendor</span>
          <span>Description</span>
          <span>Due</span>
          <span>Status</span>
          <span style={{ textAlign: 'right' }}>Amount</span>
          <span style={{ textAlign: 'right' }}>Action</span>
        </div>
        {filteredInvoices.map((inv) => (
          <InvoiceRow
            key={inv.id}
            invoice={inv}
            matchLabel={matchLabelByInvoiceId.get(inv.id) || null}
            actionBusy={actionInvoiceId === inv.id}
            onLifecycleAction={onLifecycleAction}
            onReview={onReview}
          />
        ))}
      </div>
    ) : (
      <div
        style={{
          textAlign: 'center',
          padding: '3rem',
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          borderRadius: '20px',
          border: '2px dashed var(--ml-color-border-subtle, #eee)',
        }}
      >
        <FileText size={36} color="#22c55e" style={{ opacity: 0.4, marginBottom: '1rem' }} />
        <h4
          style={{
            fontSize: '1rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            margin: '0 0 0.5rem',
          }}
        >
          No Invoices Yet
        </h4>
        <p
          style={{
            fontSize: '0.85rem',
            color: 'var(--ml-color-text-muted, #888)',
            margin: 0,
            maxWidth: '380px',
            marginLeft: 'auto',
            marginRight: 'auto',
          }}
        >
          Open a vendor and create a draft, then move it through approval. Payment lands when Inbox
          matches a bank debit.
        </p>
      </div>
    )}
  </div>
);

export default InvoicesSection;
