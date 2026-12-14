import React, { useMemo, useState } from 'react';
import { ChevronDown, Shield } from 'lucide-react';
import {
  buildPhilReversibilityTable,
  PHIL_REVERSIBILITY_TIER_COPY,
  type PhilReversibilityEntry,
  type PhilReversibilityTier,
} from '../../runtime/philReversibilityTiers';

/**
 * The reversibility tiers, rendered as declared truth beside the enforced
 * autonomy control. Four rows (reads free, drafts staged, money and people
 * with a named approver, never Phil), each with its count and an expandable
 * list of the actions the manifest puts there. The table is derived from the
 * generated manifest at render time and pinned by philReversibilityTiers.test,
 * so what a person reads here is what the runtime offers, not a promise.
 *
 * Read-only by construction: this component persists nothing and has no
 * control. Changing what Phil may do is the autonomy level in Settings > Team.
 */

const TIERS: readonly PhilReversibilityTier[] = ['read', 'draft', 'ledger', 'never'];

const INK = 'var(--ml-color-text-primary, #1f2937)';
const MUTED = 'var(--ml-color-text-muted, #475569)';
const BORDER = 'var(--ml-color-border-subtle, rgba(0,0,0,0.08))';
const GOLD = 'var(--ml-color-accent-gold, #C6A14E)';

const TIER_MARK: Record<PhilReversibilityTier, string> = {
  read: 'var(--ml-color-success, #2e7d32)',
  draft: GOLD,
  ledger: 'var(--ml-color-danger, #c0392b)',
  never: MUTED,
};

interface PhilReversibilityTiersProps {
  /** Where the enforced control lives, for the pointer line; defaults to Settings > Team. */
  controlLocation?: string;
}

export function PhilReversibilityTiers({
  controlLocation = 'Settings, then Team',
}: PhilReversibilityTiersProps) {
  const table = useMemo(() => buildPhilReversibilityTable(), []);
  const [open, setOpen] = useState<PhilReversibilityTier | null>(null);

  return (
    <section
      aria-labelledby="phil-reversibility-heading"
      data-testid="phil-reversibility-tiers"
      style={{ marginBottom: '2rem' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <Shield size={16} color={GOLD} aria-hidden />
        <h4
          id="phil-reversibility-heading"
          style={{
            margin: 0,
            fontSize: '0.95rem',
            fontWeight: 800,
            color: INK,
            letterSpacing: '0.4px',
          }}
        >
          What Phil can and cannot change
        </h4>
      </div>
      <p
        style={{
          margin: '0 0 0.9rem',
          fontSize: '0.75rem',
          color: MUTED,
          lineHeight: 1.5,
          maxWidth: 640,
        }}
      >
        Read from the live Phil manifest, so this table is what the runtime offers rather than a
        promise. The control that changes it is the Phil autonomy level in {controlLocation}.
      </p>
      <div style={{ display: 'grid', gap: '0.5rem' }}>
        {TIERS.map((tier) => {
          const entries = table.filter((entry) => entry.tier === tier);
          const copy = PHIL_REVERSIBILITY_TIER_COPY[tier];
          const expanded = open === tier;
          return (
            <div
              key={tier}
              data-testid={`phil-reversibility-tier-${tier}`}
              style={{
                border: `1px solid ${BORDER}`,
                borderLeft: `4px solid ${TIER_MARK[tier]}`,
                borderRadius: 12,
                padding: '0.7rem 0.9rem',
                background: 'var(--ml-color-surface-card, #fff)',
              }}
            >
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : tier)}
                style={{
                  display: 'flex',
                  width: '100%',
                  alignItems: 'baseline',
                  gap: '0.6rem',
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: INK }}>
                  {copy.title}
                </span>
                <span style={{ fontSize: '0.72rem', color: MUTED }}>
                  {entries.length} {entries.length === 1 ? 'action' : 'actions'}
                </span>
                <span
                  style={{ marginLeft: 'auto', color: MUTED, display: 'inline-flex' }}
                  aria-hidden
                >
                  <ChevronDown
                    size={14}
                    style={{
                      transform: expanded ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.2s',
                    }}
                  />
                </span>
              </button>
              <p
                style={{
                  margin: '0.25rem 0 0',
                  fontSize: '0.72rem',
                  color: MUTED,
                  lineHeight: 1.5,
                }}
              >
                {copy.sentence}
              </p>
              {expanded ? <TierList entries={entries} /> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function TierList({ entries }: { entries: PhilReversibilityEntry[] }) {
  return (
    <ul
      data-testid="phil-reversibility-tier-list"
      style={{
        margin: '0.6rem 0 0',
        padding: 0,
        listStyle: 'none',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
        gap: '0.25rem 0.75rem',
        fontSize: '0.72rem',
        color: INK,
      }}
    >
      {entries.map((entry) => (
        <li key={entry.id} style={{ display: 'flex', flexDirection: 'column' }}>
          <span>{entry.label}</span>
          {entry.surface ? (
            <span style={{ color: MUTED, fontSize: '0.66rem' }}>
              {entry.surface.replace(':', ' / ')}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
