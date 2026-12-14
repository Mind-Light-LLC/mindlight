import React from 'react';

/** Local depth banner so Wave C stays inside VendorsInvoicesSection. */
const WorkplaceBanner = () => (
  <div
    style={{
      padding: '1rem 1.15rem',
      borderRadius: 14,
      border: '1px solid rgba(5,150,105,0.2)',
      background: 'rgba(5,150,105,0.06)',
    }}
  >
    <div
      style={{
        fontSize: '0.62rem',
        fontWeight: 800,
        letterSpacing: '0.09em',
        textTransform: 'uppercase',
        color: '#059669',
        marginBottom: '0.35rem',
      }}
    >
      Full workplace
    </div>
    <h2
      style={{
        fontSize: '1.05rem',
        fontWeight: 800,
        margin: '0 0 0.35rem',
        color: 'var(--ml-color-text-primary, #1a1a1a)',
      }}
    >
      Vendors & invoices
    </h2>
    <p
      style={{
        fontSize: '0.8rem',
        color: 'var(--ml-color-text-muted, #666)',
        margin: 0,
        lineHeight: 1.55,
      }}
    >
      Directory, contacts, W-9, payment terms, invoice lifecycle, and bank-match history. Pay still
      happens at the bank; Inbox match marks an invoice paid.
    </p>
  </div>
);

export default WorkplaceBanner;
