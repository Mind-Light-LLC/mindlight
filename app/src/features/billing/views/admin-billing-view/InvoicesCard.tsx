import React from 'react';
import { ExternalLink } from 'lucide-react';
import BillingInvoicesTable from '../../billing-page/BillingInvoicesTable';
import type { BillingInvoice } from '../../billing-page/billingPageTypes';
import Card from './Card';

/**
 * A preview, not the list (D1.4c): the card sits beside the payment-method
 * card on the billing page and shows the newest four. The count of what it
 * hides is stated under the rows, and the door to every invoice is the
 * Stripe billing portal, offered when the parent can open it.
 */
const RECENT_INVOICES_PREVIEW = 4;

interface InvoicesCardProps {
  invoices: BillingInvoice[];
  /** Opens the billing portal, where every invoice lives. Absent when the viewer cannot. */
  onViewAll?: () => void;
}

const InvoicesCard = ({ invoices, onViewAll }: InvoicesCardProps) => {
  const hiddenCount = Math.max(0, invoices.length - RECENT_INVOICES_PREVIEW);
  return (
    <Card>
      <h3 className="text-md font-extrabold text-primary mb-4 m-0">Recent Invoices</h3>
      {invoices.length === 0 ? (
        <div className="p-6 text-center text-sm bg-gray-50 rounded-lg" style={{ color: '#52525b' }}>
          No invoices yet
        </div>
      ) : (
        <div className="flex-col gap-2">
          <BillingInvoicesTable
            invoices={invoices.slice(0, RECENT_INVOICES_PREVIEW)}
            ariaLabel="Recent workspace invoices"
          />
          {hiddenCount > 0 && (
            <div
              className="flex-between text-xxs mt-2"
              style={{ color: '#52525b', flexWrap: 'wrap', gap: '0.5rem' }}
            >
              <span>
                and {hiddenCount} more {hiddenCount === 1 ? 'invoice' : 'invoices'}
              </span>
              {onViewAll && (
                <button
                  type="button"
                  onClick={onViewAll}
                  className="btn-reset flex items-center gap-1 text-xxs font-bold text-primary"
                  style={{ minHeight: '44px' }}
                >
                  View all in billing portal <ExternalLink size={11} />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};

export default InvoicesCard;
