import React from 'react';
import { Download } from 'lucide-react';
import {
  ListRow,
  type ListRowMetadata,
  type ListRowProps,
  type ListRowStatus,
} from '@components/ui/ListRow';
import type { BillingInvoice } from './billingPageTypes';

export interface BillingInvoicesTableProps {
  invoices: BillingInvoice[];
  ariaLabel?: string;
  layout?: 'table' | 'rows';
}

const thStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '0.6rem 0.75rem',
  fontSize: '0.72rem',
  fontWeight: 800,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: '#52525b',
  borderBottom: '1px solid rgba(24, 24, 27, 0.1)',
  whiteSpace: 'nowrap',
};

const tdStyle: React.CSSProperties = {
  padding: '0.7rem 0.75rem',
  fontSize: '0.84rem',
  color: '#18181b',
  borderBottom: '1px solid rgba(24, 24, 27, 0.06)',
  verticalAlign: 'middle',
};

const receiptLinkStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  minHeight: '36px',
  padding: '0.3rem 0.6rem',
  borderRadius: '8px',
  border: '1px solid rgba(24, 24, 27, 0.14)',
  background: '#ffffff',
  color: '#18181b',
  fontSize: '0.75rem',
  fontWeight: 700,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
};

const inlineInvoiceRowStyle: React.CSSProperties = {
  padding: 0,
  border: 'none',
  borderRadius: 0,
  background: 'transparent',
  color: 'inherit',
};

function formatInvoiceAmount(amount: BillingInvoice['amount']): string | number {
  return amount != null && amount !== '' ? amount : '$0.00';
}

function toInvoiceRowStatus(statusText: string): ListRowStatus {
  if (statusText === 'PAID') return { variant: 'success', label: statusText };
  if (statusText === 'OPEN' || statusText === 'DRAFT') {
    return { variant: 'warning', label: statusText };
  }
  return { variant: 'neutral', label: statusText };
}

function renderReceiptCell(inv: BillingInvoice): React.ReactNode {
  const receiptUrl = inv.pdfUrl || inv.hostedInvoiceUrl || null;
  if (receiptUrl) {
    return (
      <a
        href={receiptUrl}
        target="_blank"
        rel="noopener noreferrer"
        style={receiptLinkStyle}
        aria-label={`Download PDF for ${inv.number || 'invoice'}`}
      >
        <Download size={13} /> PDF
      </a>
    );
  }
  return <span style={{ fontSize: '0.75rem', color: '#52525b' }}>On file</span>;
}

function buildInvoiceListRowProps(inv: BillingInvoice): ListRowProps {
  const statusText = inv.status ? inv.status.toUpperCase() : 'PAID';
  const metadata: ListRowMetadata[] = [{ label: 'Amount', value: formatInvoiceAmount(inv.amount) }];
  return {
    as: 'li',
    dense: true,
    title: inv.number || 'Invoice',
    subtitle: inv.date || 'Recent',
    metadata,
    status: toInvoiceRowStatus(statusText),
    trailing: renderReceiptCell(inv),
    style: {
      color: '#18181b',
      borderColor: 'rgba(24, 24, 27, 0.08)',
    },
  };
}

const BillingInvoicesTable = ({
  invoices,
  ariaLabel = 'Billing invoices',
  layout = 'table',
}: BillingInvoicesTableProps) => {
  return (
    <div
      role="region"
      aria-label={ariaLabel}
      tabIndex={0}
      style={{
        overflowX: 'auto',
        width: '100%',
        borderRadius: '12px',
        border: '1px solid rgba(24, 24, 27, 0.08)',
        background: '#fafaf7',
      }}
    >
      {layout === 'rows' ? (
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: '0.5rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          {invoices.map((inv, index) => (
            <ListRow
              key={inv.id ?? `${inv.number ?? 'invoice'}-${index}`}
              {...buildInvoiceListRowProps(inv)}
            />
          ))}
        </ul>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '420px' }}>
          <thead>
            <tr>
              <th scope="col" style={thStyle}>
                Invoice
              </th>
              <th scope="col" style={thStyle}>
                Date
              </th>
              <th scope="col" style={thStyle}>
                Amount
              </th>
              <th scope="col" style={thStyle}>
                Status
              </th>
              <th scope="col" style={{ ...thStyle, textAlign: 'right' }}>
                Receipt
              </th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv, index) => {
              const statusText = inv.status ? inv.status.toUpperCase() : 'PAID';
              return (
                <tr key={inv.id ?? `${inv.number ?? 'invoice'}-${index}`}>
                  <td style={{ ...tdStyle, fontWeight: 700 }}>
                    <ListRow dense title={inv.number || 'Invoice'} style={inlineInvoiceRowStyle} />
                  </td>
                  <td style={{ ...tdStyle, color: '#52525b' }}>{inv.date || 'Recent'}</td>
                  <td style={{ ...tdStyle, fontWeight: 800 }}>{formatInvoiceAmount(inv.amount)}</td>
                  <td style={tdStyle}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '0.2rem 0.5rem',
                        borderRadius: '6px',
                        background: 'rgba(21, 128, 61, 0.1)',
                        color: '#166534',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                      }}
                    >
                      {statusText}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>{renderReceiptCell(inv)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
};

export default BillingInvoicesTable;
