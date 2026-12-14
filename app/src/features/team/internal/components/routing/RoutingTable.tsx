import React from 'react';
import { Card } from '@components/ui/Card';
import CustomSelect from '@components/ui/CustomSelect';
import { borders, colors, radius } from '@styles/tokens';
import { ROUTED_CAPABILITIES, WINDOW_CHOICES, type RouteRowState, type Seat } from './routingModel';
import { SeatPicker } from './SeatPicker';

/**
 * One row per kind of work: work, owner, approves, then, backup. The grid
 * template is shared by the header strip and every row so the columns line up,
 * the way the staff roster does it.
 */
const GRID =
  'minmax(200px,1.6fr) minmax(150px,1fr) minmax(150px,1fr) minmax(120px,0.7fr) minmax(150px,1fr)';

const WINDOW_OPTIONS = WINDOW_CHOICES.map((h) => ({
  value: String(h),
  label: `${h}h`,
}));

export interface RoutingTableProps {
  rows: RouteRowState[];
  seats: Seat[];
  canEdit: boolean;
  onChange: (key: string, patch: Partial<RouteRowState>) => void;
}

const cellText: React.CSSProperties = {
  fontSize: '0.8rem',
  color: colors.textSecondary,
};

export function RoutingTable({ rows, seats, canEdit, onChange }: RoutingTableProps): JSX.Element {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const groups = [...new Set(ROUTED_CAPABILITIES.map((c) => c.group))];
  return (
    <Card padding="none">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
          padding: '0.75rem 1.25rem',
          borderBottom: borders.subtle,
          background: colors.offWhite,
        }}
      >
        <span
          style={{
            fontSize: '0.68rem',
            fontWeight: 800,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: colors.textSecondary,
          }}
        >
          ROUTING · WHO OWNS, APPROVES AND BACKS UP EACH KIND OF WORK
        </span>
      </div>
      <div
        role="row"
        style={{
          display: 'grid',
          gridTemplateColumns: GRID,
          gap: '0.5rem',
          padding: '0.85rem 1.25rem',
          borderBottom: borders.subtle,
          fontSize: '0.72rem',
          fontWeight: 700,
          color: colors.textSecondary,
        }}
      >
        <span>Work</span>
        <span>Owner</span>
        <span>Approves</span>
        <span>Then</span>
        <span>Backup</span>
      </div>

      {groups.map((group) => (
        <React.Fragment key={group}>
          <div
            style={{
              padding: '0.7rem 1.25rem 0.35rem',
              fontSize: '0.66rem',
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: colors.textSecondary,
              background: `color-mix(in srgb, ${colors.gold} 5%, transparent)`,
            }}
          >
            {group}
          </div>
          {ROUTED_CAPABILITIES.filter((c) => c.group === group).map((cap) => {
            const row = byKey.get(cap.key);
            if (!row) return null;
            const pickerId = cap.key.replace(/\./g, '-');
            return (
              <div
                key={cap.key}
                role="row"
                data-testid={`route-row-${cap.key}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: GRID,
                  gap: '0.5rem',
                  alignItems: 'center',
                  padding: '0.7rem 1.25rem',
                  borderBottom: borders.subtle,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      color: colors.textPrimary,
                    }}
                  >
                    {cap.what}
                  </div>
                  <div
                    style={{
                      ...cellText,
                      fontSize: '0.72rem',
                      marginTop: '0.1rem',
                    }}
                  >
                    {cap.detail}
                  </div>
                </div>
                <SeatPicker
                  id={`route-${pickerId}-owner`}
                  label={`${cap.what}: owner`}
                  role="owner"
                  value={row.ownerSeatId}
                  seats={seats}
                  disabled={!canEdit}
                  onChange={({ seatId }) => onChange(cap.key, { ownerSeatId: seatId })}
                />
                <SeatPicker
                  id={`route-${pickerId}-approver`}
                  label={`${cap.what}: approver`}
                  role="approver"
                  value={row.approverSeatId}
                  noApproval={!row.requiresApproval}
                  seats={seats}
                  disabled={!canEdit}
                  onChange={({ seatId, noApproval }) =>
                    onChange(cap.key, {
                      approverSeatId: seatId,
                      requiresApproval: !noApproval,
                    })
                  }
                />
                {row.requiresApproval ? (
                  <CustomSelect
                    id={`route-${pickerId}-window`}
                    aria-label={`${cap.what}: escalation window`}
                    value={String(row.windowHours)}
                    options={WINDOW_OPTIONS}
                    disabled={!canEdit}
                    variant="inline"
                    style={{ width: '4.5rem' }}
                    onChange={(e) =>
                      onChange(cap.key, {
                        windowHours: Number(e.target.value),
                      })
                    }
                  />
                ) : (
                  <span style={cellText}>The owner sends</span>
                )}
                <SeatPicker
                  id={`route-${pickerId}-backup`}
                  label={`${cap.what}: backup`}
                  role="backup"
                  value={row.backupSeatId}
                  seats={seats}
                  disabled={!canEdit}
                  onChange={({ seatId }) => onChange(cap.key, { backupSeatId: seatId })}
                />
              </div>
            );
          })}
        </React.Fragment>
      ))}
      <div style={{ height: radius.md }} aria-hidden />
    </Card>
  );
}
