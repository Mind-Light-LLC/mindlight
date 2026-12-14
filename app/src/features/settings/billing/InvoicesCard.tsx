import React from 'react';
import { Receipt, Download, Loader2 } from 'lucide-react';
import { SettingsSection, SETTINGS_THEME as T } from '../shell';
import type { Invoice } from './useBillingFinancials';

export type InvoicesCardProps = {
  invoices: Invoice[];
  loading: boolean;
};

/** Recent billing history: divided rows with a paid chip and PDF download. */
export const InvoicesCard: React.FC<InvoicesCardProps> = ({ invoices, loading }) => (
  <SettingsSection title="Invoices" description="Your recent billing history.">
    <div style={{ padding: '0.55rem 1.25rem 1.1rem' }}>
      {loading ? (
        <div style={{ padding: '1.5rem', display: 'flex', justifyContent: 'center' }}>
          <Loader2 size={22} style={{ color: T.gold }} className="animate-spin" />
        </div>
      ) : invoices.length === 0 ? (
        <div
          style={{
            marginTop: '0.55rem',
            padding: '1.6rem 1.25rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.6rem',
            textAlign: 'center',
            border: `1px dashed ${T.borderStrong}`,
            borderRadius: 12,
          }}
        >
          <Receipt size={26} style={{ color: T.muted }} aria-hidden />
          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: T.ink }}>No invoices yet</div>
          <div style={{ fontSize: '0.75rem', color: T.muted, maxWidth: 280 }}>
            Invoices appear here after your first billing cycle on a paid plan.
          </div>
        </div>
      ) : (
        invoices.map((inv, idx) => (
          <button
            key={inv.id}
            type="button"
            onClick={() => inv.pdfUrl && window.open(inv.pdfUrl, '_blank')}
            aria-label={inv.pdfUrl ? `Download invoice ${inv.number}` : `Invoice ${inv.number}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              width: '100%',
              padding: '0.75rem 0',
              background: 'transparent',
              border: 'none',
              borderTop: idx === 0 ? 'none' : `1px solid ${T.borderSubtle}`,
              cursor: inv.pdfUrl ? 'pointer' : 'default',
              textAlign: 'left',
              fontFamily: T.font,
            }}
          >
            <span
              aria-hidden
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: T.surface,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: T.muted,
                flexShrink: 0,
              }}
            >
              <Receipt size={15} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: 'block',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: T.ink,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {inv.number}
              </span>
              <span style={{ display: 'block', fontSize: '0.72rem', color: T.muted }}>
                {inv.date}
              </span>
            </span>
            {inv.status && (
              <span
                style={{
                  padding: '0.15rem 0.6rem',
                  borderRadius: 9999,
                  background: 'rgba(16,185,129,0.12)',
                  color: T.success,
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {inv.status.charAt(0).toUpperCase() + inv.status.slice(1).toLowerCase()}
              </span>
            )}
            <span
              style={{
                fontWeight: 700,
                fontSize: '0.82rem',
                color: T.ink,
                fontVariantNumeric: 'tabular-nums',
                flexShrink: 0,
              }}
            >
              {inv.amount}
            </span>
            {inv.pdfUrl && (
              <Download size={14} style={{ color: T.muted, flexShrink: 0 }} aria-hidden />
            )}
          </button>
        ))
      )}
    </div>
  </SettingsSection>
);
