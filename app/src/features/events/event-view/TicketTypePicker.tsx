/**
 * The tier list on the public event page.
 *
 * WHY THIS EXISTS. `event_ticket_types` shipped with a composer to define tiers
 * and an API to read them, but the public page still sold one flat
 * `ticket_price`, so a buyer could not reach a tier at all. Tiers were
 * definable and unbuyable. This is the buy side.
 *
 * THE DEDUCTIBLE LINE IS THE POINT. Each tier states what the buyer pays, what
 * they receive in return, and therefore what is deductible. That sentence is a
 * legal requirement on the receipt and the number the organizer previously had
 * nowhere to record; showing it at the moment of choosing is what makes it true
 * rather than a footnote generated later.
 *
 * REMAINING COUNTS ARE NOT SHOWN. `event_ticket_type_sold` is SECURITY INVOKER
 * over an RLS-protected table, so an anonymous visitor reads 0 no matter how
 * many are gone, and a "12 left" badge here would say "available" on a sold-out
 * tier. Capacity is enforced server-side in `stripe-api` at purchase time, which
 * is the check that actually has to hold. Exposing scarcity publicly is a
 * separate decision that has not been made.
 */
import React from 'react';
import { Check } from 'lucide-react';

import { EVENT_WORKSPACE_TOKENS as T } from '../theme/workspaceTokens';
import { formatOrgMoney, type OrgMoneyRow } from '@/lib/jurisdiction/formatOrgMoney';

export interface TicketType {
  id: string;
  name: string;
  description?: string | null;
  price: number | string;
  fair_market_value?: number | string | null;
  deductible_amount?: number | string | null;
  seats_per_ticket?: number | null;
}

export interface TicketTypePickerProps {
  ticketTypes: TicketType[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  org?: OrgMoneyRow;
}

const money = (value: number, org?: OrgMoneyRow) =>
  formatOrgMoney(org, value, {
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  });

/**
 * What a buyer can actually deduct. Derived here only for display; the stored
 * `deductible_amount` is a generated column and stays the source of truth.
 */
function deductibleFor(type: TicketType): number {
  if (type.deductible_amount !== null && type.deductible_amount !== undefined) {
    return Number(type.deductible_amount);
  }
  return Math.max(Number(type.price || 0) - Number(type.fair_market_value || 0), 0);
}

export function TicketTypePicker({
  ticketTypes,
  selectedId,
  onSelect,
  org,
}: TicketTypePickerProps) {
  if (!ticketTypes?.length) return null;

  return (
    <div
      role="radiogroup"
      aria-label="Ticket type"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
    >
      {ticketTypes.map((type) => {
        const selected = type.id === selectedId;
        const price = Number(type.price || 0);
        const deductible = deductibleFor(type);
        const seats = Number(type.seats_per_ticket || 1);

        return (
          <button
            key={type.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onSelect(type.id)}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.7rem',
              textAlign: 'left',
              padding: '0.8rem 0.9rem',
              borderRadius: '12px',
              cursor: 'pointer',
              font: 'inherit',
              color: T.ink,
              background: selected ? T.accentSoft : 'transparent',
              border: `1px solid ${selected ? T.accent : T.borderSubtle}`,
              transition: 'background 0.15s, border-color 0.15s',
            }}
          >
            <span
              aria-hidden
              style={{
                width: 18,
                height: 18,
                borderRadius: '50%',
                marginTop: 2,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: `1px solid ${selected ? T.accent : T.borderStrong}`,
                background: selected ? T.accent : 'transparent',
              }}
            >
              {selected ? <Check size={12} color="#fff" /> : null}
            </span>

            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  alignItems: 'baseline',
                }}
              >
                <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{type.name}</span>
                <span style={{ fontWeight: 700, fontSize: '0.95rem', whiteSpace: 'nowrap' }}>
                  {price === 0 ? 'Free' : money(price, org)}
                </span>
              </span>

              {type.description ? (
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.82rem',
                    color: T.muted,
                    marginTop: '0.2rem',
                  }}
                >
                  {type.description}
                </span>
              ) : null}

              <span
                style={{
                  display: 'block',
                  fontSize: '0.75rem',
                  color: T.muted,
                  marginTop: '0.25rem',
                }}
              >
                {seats > 1 ? `Admits ${seats}. ` : null}
                {price > 0 && deductible > 0
                  ? `${money(deductible, org)} of this is tax deductible.`
                  : price > 0
                    ? 'None of this is tax deductible.'
                    : null}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
