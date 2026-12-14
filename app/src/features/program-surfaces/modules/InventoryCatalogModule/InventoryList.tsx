import type { CSSProperties } from 'react';
import { Minus, Plus, X } from 'lucide-react';

import type { ProgramSurfaceRecord } from '@api';
import { borders, colors, radius, typography } from '@styles/tokens';

import { directionLabel, parseInventoryItem, type InventoryDirection } from './inventoryModel';

export type InventorySenderBadge = {
  name: string;
  role: string;
};

export type InventoryListProps = {
  records: ProgramSurfaceRecord[];
  onAdjust: (record: ProgramSurfaceRecord, nextQuantity: number) => void;
  onRemove: (record: ProgramSurfaceRecord) => void;
  onConfirmCount?: (record: ProgramSurfaceRecord) => void;
  resolveSender?: (phone: string) => InventorySenderBadge | null;
};

function formatShortTime(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function directionColor(direction: InventoryDirection): string {
  return direction === 'outbound' ? colors.orange : colors.successAlt;
}

const stepBtn: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 26,
  height: 26,
  borderRadius: radius.sm,
  border: borders.light,
  background: 'var(--ml-color-bg-surface, #ffffff)',
  color: colors.textPrimary,
  cursor: 'pointer',
};

export function InventoryList({
  records,
  onAdjust,
  onRemove,
  onConfirmCount,
  resolveSender,
}: InventoryListProps) {
  return (
    <ul
      style={{
        listStyle: 'none',
        margin: 0,
        padding: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.45rem',
      }}
    >
      {records.map((record) => {
        const item = parseInventoryItem(record.data);
        const sender = item.phone && resolveSender ? resolveSender(item.phone) : null;
        const timeLabel = formatShortTime(item.recordedAt ?? record.created_at);
        return (
          <li
            key={record.id}
            data-testid="inventory-row"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              padding: '0.55rem 0.65rem',
              borderRadius: radius.md,
              border: borders.subtle,
              background: 'var(--ml-color-bg-surface, #ffffff)',
            }}
          >
            {item.mediaUrl ? (
              <img
                src={item.mediaUrl}
                alt={item.name || 'Pantry photo'}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: radius.sm,
                  objectFit: 'cover',
                  flex: 'none',
                  border: borders.subtle,
                }}
              />
            ) : null}
            <div
              style={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: '0.15rem',
              }}
            >
              <div
                style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}
              >
                <span
                  style={{
                    fontSize: typography.xs,
                    fontWeight: typography.bold,
                    textTransform: 'uppercase',
                    letterSpacing: typography.wide,
                    color: item.waste ? colors.orange : directionColor(item.direction),
                    minWidth: 26,
                  }}
                >
                  {item.waste ? 'Waste' : directionLabel(item.direction)}
                </span>
                <span
                  style={{
                    fontSize: typography.base,
                    color: colors.textPrimary,
                    fontWeight: typography.semibold,
                  }}
                >
                  {item.name || 'Untitled'}
                </span>
                {!item.confirmed && onConfirmCount ? (
                  <button
                    type="button"
                    onClick={() => onConfirmCount(record)}
                    style={{
                      padding: '0.15rem 0.55rem',
                      borderRadius: '999px',
                      border: `1px solid ${colors.successAlt}`,
                      background: 'rgba(21, 128, 61, 0.08)',
                      color: colors.successAlt,
                      fontSize: typography.xs,
                      fontWeight: typography.semibold,
                      cursor: 'pointer',
                    }}
                  >
                    Confirm {item.quantity} {item.unit}
                  </button>
                ) : null}
              </div>
              {sender || item.phone || timeLabel ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontSize: typography.xs,
                    color: colors.textTertiary,
                    flexWrap: 'wrap',
                  }}
                >
                  {sender ? (
                    <span
                      style={{
                        padding: '0.08rem 0.45rem',
                        borderRadius: '999px',
                        background: 'var(--ml-color-bg-surface, rgba(24,24,27,0.06))',
                        color: colors.textPrimary,
                        fontWeight: typography.semibold,
                      }}
                    >
                      {sender.name} · {sender.role}
                    </span>
                  ) : item.phone ? (
                    <span>{item.phone}</span>
                  ) : null}
                  {timeLabel ? <span>{timeLabel}</span> : null}
                </div>
              ) : null}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => onAdjust(record, Math.max(0, item.quantity - 1))}
                style={stepBtn}
              >
                <Minus size={14} aria-hidden />
              </button>
              <span
                style={{
                  minWidth: 52,
                  textAlign: 'center',
                  fontSize: typography.base,
                  color: colors.textPrimary,
                }}
              >
                {item.quantity} {item.unit}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => onAdjust(record, item.quantity + 1)}
                style={stepBtn}
              >
                <Plus size={14} aria-hidden />
              </button>
            </div>
            <button
              type="button"
              aria-label={`Remove ${item.name || 'item'}`}
              onClick={() => onRemove(record)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                border: 'none',
                background: 'transparent',
                color: colors.textTertiary,
                cursor: 'pointer',
                padding: '0.2rem',
              }}
            >
              <X size={15} aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
