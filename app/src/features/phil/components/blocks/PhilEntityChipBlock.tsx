import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import {
  Calendar,
  FolderOpen,
  HandHeart,
  Megaphone,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { PhilBlock } from '@/types/philEnvelope';

/**
 * Entity-chip block: a small inline pill ("Prospects · 3") with an entity icon.
 * Purely presentational, carries no actions and executes nothing. Renders the
 * label alone when `count` is absent, and "label · 0" for a zero count, never a
 * blank chip or "NaN".
 *
 * `entity_chip` is NOT in the `PhilBlock` union (the byte-mirrored envelope
 * contract this slug does not re-touch), so this reads its fields structurally
 * off the block, tolerant of a minimal block, exactly as `PhilBlockUnknown`
 * does. Founder owns the final look; this is minimal + token-aligned.
 *
 * No `any`.
 */

type EntityKind = 'prospect' | 'grant' | 'program' | 'donor' | 'event' | 'campaign' | 'team';

interface ChipView {
  label: string;
  count: number | null;
  entity: EntityKind | null;
}

const ENTITY_ICONS: Record<EntityKind, LucideIcon> = {
  prospect: Target,
  grant: Target,
  program: FolderOpen,
  donor: HandHeart,
  event: Calendar,
  campaign: Megaphone,
  team: Users,
};

const GOLD = 'var(--ml-color-accent-gold, #C6A14E)';

export interface PhilEntityChipBlockProps {
  block: PhilBlock;
  'data-testid'?: string;
}

function isEntityKind(value: unknown): value is EntityKind {
  return (
    value === 'prospect' ||
    value === 'grant' ||
    value === 'program' ||
    value === 'donor' ||
    value === 'event' ||
    value === 'campaign' ||
    value === 'team'
  );
}

/** Narrow the structural chip fields off a block, with safe defaults. Never throws. */
function readChipView(block: PhilBlock): ChipView {
  const record = block as unknown as Record<string, unknown>;
  const rawLabel = record.label;
  const label =
    typeof rawLabel === 'string' && rawLabel.trim().length > 0 ? rawLabel.trim() : 'Items';
  const rawCount = record.count;
  const count =
    typeof rawCount === 'number' && Number.isFinite(rawCount)
      ? Math.max(0, Math.trunc(rawCount))
      : null;
  const entity = isEntityKind(record.entity) ? record.entity : null;
  return { label, count, entity };
}

export function PhilEntityChipBlock({
  block,
  'data-testid': testId = 'phil-block-entity-chip',
}: PhilEntityChipBlockProps) {
  const view = readChipView(block);
  const Icon = view.entity ? ENTITY_ICONS[view.entity] : Target;
  const accessibleLabel = view.count === null ? view.label : `${view.label}, ${view.count}`;

  return (
    <span
      data-testid={testId}
      data-block-kind="entity_chip"
      aria-label={accessibleLabel}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        maxWidth: '100%',
        padding: '0.28rem 0.6rem',
        marginTop: '0.3rem',
        borderRadius: '999px',
        border:
          '1px solid color-mix(in srgb, var(--ml-color-accent-gold, #b8933f) 22%, transparent)',
        background: String(neutralGlass().background),
        fontSize: '0.72rem',
        fontWeight: 600,
        color: 'var(--ml-color-text-muted, #475569)',
        boxSizing: 'border-box',
      }}
    >
      <Icon size={12} color={GOLD} aria-hidden style={{ flexShrink: 0 }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {view.label}
      </span>
      {view.count !== null ? (
        <span
          data-testid="phil-block-entity-chip-count"
          style={{
            color: GOLD,
            fontVariantNumeric: 'tabular-nums',
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          · {view.count}
        </span>
      ) : null}
    </span>
  );
}
