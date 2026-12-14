import React from 'react';
import { Calendar, FolderOpen, Megaphone } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PhilActionCard } from './blocks/PhilActionCard';

type EntityType = 'campaign' | 'event' | 'program';

export interface EntityCardData {
  type: EntityType;
  id: string;
  title: string;
  status: string;
  goal?: number;
  date?: string;
  location?: string;
}

const ENTITY_CONFIG: Record<EntityType, { icon: LucideIcon; label: string }> = {
  campaign: { icon: Megaphone, label: 'Campaign' },
  event: { icon: Calendar, label: 'Event' },
  program: { icon: FolderOpen, label: 'Program' },
};

const formatDate = (iso: string | undefined) => {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
};

const formatCurrency = (n: number | undefined) => {
  if (!n) return null;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n);
};

/**
 * The receipt for a campaign, event or program Phil created: Phil's action card
 * in its `approved` state, so a created record reads like every other decision
 * that already went through. The eyebrow names what was made, the receipt says
 * the status it was created in plus its date, place or goal when it has one.
 * Presentational only; it runs nothing.
 */
export const EntityCreatedCard: React.FC<{ data: EntityCardData }> = ({ data }) => {
  const config = ENTITY_CONFIG[data.type] || ENTITY_CONFIG.campaign;

  const detail =
    data.type === 'event'
      ? formatDate(data.date) || data.location || null
      : data.type === 'campaign'
        ? data.goal
          ? `Goal: ${formatCurrency(data.goal)}`
          : null
        : null;

  return (
    <PhilActionCard
      state="approved"
      icon={config.icon}
      eyebrow={`${config.label} created`}
      title={data.title}
      receipt={`Created as ${data.status}${detail ? ` · ${detail}` : ''}`}
      data-testid="phil-entity-created-card"
    />
  );
};

/** A record Phil created, as a client-side block in the core registry. */
export interface PhilEntityCreatedClientBlock {
  kind: 'entity_created';
  data: EntityCardData;
}

/** The registry entry for `entity_created`. */
export function PhilEntityCreatedBlock({ block }: { block: PhilEntityCreatedClientBlock }) {
  return <EntityCreatedCard data={block.data} />;
}
