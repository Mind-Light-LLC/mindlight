/**
 * Admission tiers: general admission, VIP, a table of ten, a sponsorship.
 *
 * Tiers are added from presets rather than built from an empty row, for the
 * same reason the rest of the composer is chips: an organizer pricing their
 * first gala has no idea what a good tier looks like, and a blank name/price/
 * capacity grid does not tell them.
 *
 * FAIR MARKET VALUE IS THE FIELD PEOPLE SKIP AND SHOULD NOT. When a donor pays
 * $150 for a seat at a dinner worth $60, only $90 is deductible and the receipt
 * has to say so. The deductible figure is shown live under each tier so the
 * number is visible while the price is being chosen, instead of surfacing for
 * the first time on a receipt somebody has to correct later.
 */
import React from 'react';
import { Plus, Trash2 } from 'lucide-react';

import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';

import { Chip, ChipRow, Section, inputStyle } from './ComposerPrimitives';
import { TICKET_TYPE_PRESETS, type DraftTicketType } from './eventPresets';
import { formatOrgMoney, type OrgMoneyRow } from '@/lib/jurisdiction/formatOrgMoney';

export interface TicketTypesFieldProps {
  ticketTypes: DraftTicketType[];
  onChange: (next: DraftTicketType[]) => void;
  org?: OrgMoneyRow;
}

const money = (value: number, org?: OrgMoneyRow) =>
  formatOrgMoney(org, value, { maximumFractionDigits: 0 });

export function TicketTypesField({ ticketTypes, onChange, org }: TicketTypesFieldProps) {
  const update = (index: number, patch: Partial<DraftTicketType>) =>
    onChange(ticketTypes.map((t, i) => (i === index ? { ...t, ...patch } : t)));

  const remove = (index: number) => onChange(ticketTypes.filter((_, i) => i !== index));

  const add = (preset: (typeof TICKET_TYPE_PRESETS)[number]) => {
    // Names are unique per event in the database, so a second "VIP" gets a
    // suffix here rather than failing on save with a constraint error.
    const taken = new Set(ticketTypes.map((t) => t.name.trim().toLowerCase()));
    let name: string = preset.name;
    let n = 2;
    while (taken.has(name.trim().toLowerCase())) name = `${preset.name} ${n++}`;
    onChange([...ticketTypes, { ...preset.draft, name }]);
  };

  return (
    <Section label="Ticket types" hint="What people can buy, and what it costs">
      <ChipRow>
        {TICKET_TYPE_PRESETS.map((preset) => (
          <Chip
            key={preset.id}
            label={preset.name}
            hint={preset.hint}
            icon={Plus}
            selected={false}
            onSelect={() => add(preset)}
          />
        ))}
      </ChipRow>

      {ticketTypes.length === 0 ? (
        <p style={{ margin: 0, fontSize: '0.8rem', color: T.muted }}>
          No tiers yet. Add one above, or leave this empty to sell a single ticket at the price you
          set under Admission.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {ticketTypes.map((type, index) => {
            const deductible = Math.max(
              Number(type.price || 0) - Number(type.fair_market_value || 0),
              0,
            );
            return (
              <div
                key={index}
                style={{
                  border: `1px solid ${T.borderSubtle}`,
                  borderRadius: '12px',
                  padding: '0.8rem',
                  background: T.bgSurface,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                }}
              >
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={type.name}
                    onChange={(e) => update(index, { name: e.target.value })}
                    aria-label={`Tier ${index + 1} name`}
                    placeholder="Tier name"
                    style={{ ...inputStyle, fontWeight: 600, flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={`Remove ${type.name || 'this tier'}`}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      color: T.muted,
                      padding: '0.35rem',
                      display: 'flex',
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(7rem, 1fr))',
                    gap: '0.45rem',
                  }}
                >
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                    <span style={{ fontSize: '0.66rem', color: T.muted }}>Price</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="decimal"
                      value={type.price}
                      onChange={(e) => update(index, { price: e.target.value })}
                      style={inputStyle}
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                    <span style={{ fontSize: '0.66rem', color: T.muted }}>Value received</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="decimal"
                      value={type.fair_market_value}
                      onChange={(e) => update(index, { fair_market_value: e.target.value })}
                      style={inputStyle}
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                    <span style={{ fontSize: '0.66rem', color: T.muted }}>How many</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      value={type.quantity_total}
                      onChange={(e) => update(index, { quantity_total: e.target.value })}
                      placeholder="No limit"
                      style={inputStyle}
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                    <span style={{ fontSize: '0.66rem', color: T.muted }}>Seats each</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      value={type.seats_per_ticket}
                      onChange={(e) => update(index, { seats_per_ticket: e.target.value })}
                      style={inputStyle}
                    />
                  </label>
                </div>

                <p style={{ margin: 0, fontSize: '0.73rem', color: T.muted }}>
                  {Number(type.price || 0) === 0
                    ? 'Free, so nothing to deduct.'
                    : `Buyer pays ${money(Number(type.price || 0), org)}, receives ${money(
                        Number(type.fair_market_value || 0),
                        org,
                      )} in value, so ${money(deductible, org)} is tax deductible.`}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}
