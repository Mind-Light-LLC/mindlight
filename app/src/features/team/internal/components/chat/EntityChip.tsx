import React from 'react';
import {
  FileText,
  HeartHandshake,
  Layers,
  Megaphone,
  Calendar,
  CheckSquare,
  User,
  Building2,
  type LucideIcon,
} from 'lucide-react';
import type { EntityChip as EntityChipData, EntityKind } from '../../../utils/teamSystemEvents';

const ENTITY_ICON: Record<EntityKind, LucideIcon> = {
  grant: FileText,
  donation: HeartHandshake,
  program: Layers,
  campaign: Megaphone,
  event: Calendar,
  task: CheckSquare,
  member: User,
  nonprofit: Building2,
};

const ENTITY_COLOR: Record<EntityKind, string> = {
  grant: 'var(--team-accent, #6366f1)',
  donation: 'var(--ml-color-success)',
  program: 'var(--ml-color-info)',
  campaign: 'var(--ml-color-accent-gold)',
  event: 'var(--team-accent, #6366f1)',
  task: 'var(--team-accent, #6366f1)',
  member: 'var(--ml-color-info)',
  nonprofit: '#B8860B',
};

type EntityChipProps = {
  chip: EntityChipData;
  onOpen?: (chip: EntityChipData) => void;
};

/** A live reference to a platform record (grant, donor, task, ...) inside chat. */
const EntityChip = ({ chip, onOpen }: EntityChipProps) => {
  const Icon = ENTITY_ICON[chip.kind];
  const color = ENTITY_COLOR[chip.kind];

  const inner = (
    <>
      <Icon size={12} color={color} />
      <span style={{ fontWeight: 700 }}>{chip.label}</span>
      {chip.status && (
        <span
          style={{
            fontSize: '0.62rem',
            fontWeight: 700,
            color,
            background: `${color}1a`,
            borderRadius: 999,
            padding: '0.05rem 0.4rem',
          }}
        >
          {chip.status}
        </span>
      )}
    </>
  );

  const style: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.2rem 0.5rem',
    background: `${color}12`,
    border: `1px solid ${color}33`,
    borderRadius: 999,
    fontSize: '0.72rem',
    color: 'var(--ml-color-text-primary)',
    textDecoration: 'none',
    cursor: onOpen || chip.href ? 'pointer' : 'default',
    maxWidth: '100%',
  };

  if (onOpen) {
    return (
      <button
        type="button"
        onClick={() => onOpen(chip)}
        style={{ ...style, border: `1px solid ${color}33` }}
      >
        {inner}
      </button>
    );
  }
  if (chip.href) {
    return (
      <a href={chip.href} style={style}>
        {inner}
      </a>
    );
  }
  return <span style={style}>{inner}</span>;
};

export default EntityChip;
