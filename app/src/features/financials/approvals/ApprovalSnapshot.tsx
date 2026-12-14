import React from 'react';
import type { FinanceApprovalContent } from '@api/domains/approvals';
import { formatApprovalAmount } from './approvalMoney';

const labels: Record<string, string> = {
  id: 'Record ID',
  nonprofit_id: 'Organization ID',
  vendor_id: 'Vendor ID',
  created_by: 'Created by',
  submitted_by: 'Submitted by',
  invoice_number: 'Invoice number',
  invoice_date: 'Invoice date',
  due_date: 'Due date',
  expense_date: 'Expense date',
  expense_category: 'Expense category',
  fund_id: 'Fund ID',
  grant_id: 'Grant ID',
  attachment_url: 'Invoice attachment',
  receipt_url: 'Receipt',
  business_unit: 'Business unit',
  contact_name: 'Contact',
  contact_email: 'Email',
  contact_phone: 'Phone',
  payment_terms: 'Payment terms',
  w9_status: 'W-9 status',
  is_active: 'Active',
};
function valueText(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'string' && value.trim() ? value : 'Not recorded';
}
function Details({ items }: { items: [string, unknown][] }) {
  return (
    <dl
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(8rem, 1fr) 2fr',
        gap: '0.5rem 1rem',
        margin: '1rem 0',
      }}
    >
      {items.map(([key, value]) => (
        <React.Fragment key={key}>
          <dt style={{ opacity: 0.75 }}>{labels[key] ?? key.replace(/_/g, ' ')}</dt>
          <dd style={{ margin: 0, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
            {key.endsWith('_url') && typeof value === 'string' && /^https?:\/\//i.test(value) ? (
              <a href={value} target="_blank" rel="noopener noreferrer">
                Open attachment
              </a>
            ) : (
              valueText(value)
            )}
          </dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

export function ApprovalSnapshot({ content }: { content: FinanceApprovalContent }) {
  const invoice = content.entity_type === 'invoice';
  return (
    <section aria-label="Details being approved" style={{ display: 'grid', gap: '0.75rem' }}>
      <strong style={{ fontSize: '1.8rem', lineHeight: 1.2 }}>
        {formatApprovalAmount(content.subject.amount, content.subject.currency)}
      </strong>
      {invoice && <h3 style={{ margin: 0 }}>{content.vendor.name}</h3>}
      <p style={{ margin: 0 }}>{content.subject.description || 'Description not recorded'}</p>
      <p style={{ margin: 0, opacity: 0.75 }}>
        {invoice
          ? `Invoice date: ${content.subject.invoice_date || 'Not recorded'}`
          : `Expense date: ${content.subject.expense_date || 'Not recorded'}`}
      </p>
      <details>
        <summary style={{ cursor: 'pointer', minHeight: 44, paddingTop: '0.75rem' }}>
          All details being approved
        </summary>
        <Details
          items={Object.entries(content.subject).filter(
            ([key]) => !['amount', 'currency', 'description'].includes(key),
          )}
        />
        {invoice && (
          <>
            <h4>Vendor details</h4>
            <Details items={Object.entries(content.vendor).filter(([key]) => key !== 'name')} />
          </>
        )}
      </details>
    </section>
  );
}
