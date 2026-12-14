import React from 'react';
import type { UnverifiedVendorTotal } from './vendorSpendModel';

export function UnverifiedVendorSpend({ vendors }: { vendors: readonly UnverifiedVendorTotal[] }) {
  if (vendors.length === 0) return null;
  return (
    <details
      aria-label="Unverified vendor totals"
      style={{ fontSize: '0.76rem', color: 'var(--ml-color-text-muted)', lineHeight: 1.5 }}
    >
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>
        Unverified stored totals ({vendors.length})
      </summary>
      <p>Excluded from the chart. No paid invoices support these stored totals.</p>
      <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
        {vendors.map((vendor) => (
          <li key={vendor.key}>
            {vendor.label}:{' '}
            <span>
              {vendor.amountUsd.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}{' '}
              unverified
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
