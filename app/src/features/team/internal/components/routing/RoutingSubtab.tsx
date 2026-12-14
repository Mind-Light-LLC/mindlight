import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Route, Save } from 'lucide-react';
import { capabilityRoutesApi, type CapabilityRoutingState } from '@api';
import { Card } from '@components/ui/Card';
import { useToast } from '@components/ui/Toast';
import { accentGlass } from '@styles/accentGlass';
import { colors, radius, typography } from '@styles/tokens';
import { RoutingTable } from './RoutingTable';
import {
  canEditRouting,
  lastSavedAt,
  routesFromRows,
  rowsFromRoutes,
  seatsForTable,
  seatsFromTeam,
  seatsNeedingAPerson,
  type RouteRowState,
  type TeamRosterRow,
} from './routingModel';

/** The Approvals group's gold, shared with Outbound and Field reports. */
const ROUTING_ACCENT = 'var(--ml-color-accent-gold, #8b6c2f)';

export interface RoutingSubtabProps {
  nonprofitId: string;
  team: TeamRosterRow[];
  userId: string | null | undefined;
  /** Opens Staffing, where a person's approval role is set. */
  onShowStaff: () => void;
}

/**
 * Team > Approvals > Routing: who owns, approves, and backs up each kind of
 * work. The standard a task carries from the moment it is created. Reads the
 * three org tables, edits in memory, and writes them back as one save; the
 * seats are cut from the roster on that save, one per active member.
 */
export function RoutingSubtab({
  nonprofitId,
  team,
  userId,
  onShowStaff,
}: RoutingSubtabProps): JSX.Element {
  const toast = useToast();
  const [saved, setSaved] = useState<CapabilityRoutingState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rows, setRows] = useState<RouteRowState[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await capabilityRoutesApi.load(nonprofitId);
    if (error || !data) {
      setLoadError('Could not load routing.');
      setSaved({ positions: [], assignments: [], routes: [] });
      setRows(rowsFromRoutes([]));
      return;
    }
    setLoadError(null);
    setSaved(data);
    setRows(rowsFromRoutes(data.routes));
    setDirty(false);
  }, [nonprofitId]);

  useEffect(() => {
    void load();
  }, [load]);

  const canEdit = canEditRouting(team, userId);
  const seats = useMemo(
    () =>
      seatsForTable(nonprofitId, team, {
        positions: saved?.positions ?? [],
        assignments: saved?.assignments ?? [],
      }),
    [nonprofitId, team, saved],
  );
  const needsPerson = seatsNeedingAPerson(rows, seats);
  const belowFloor = seats.filter((s) => s.personName && !s.canDecide).length;
  const savedStamp = lastSavedAt(saved?.routes ?? []);

  const handleChange = (key: string, patch: Partial<RouteRowState>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setDirty(true);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    const { positions, assignments } = seatsFromTeam(nonprofitId, team);
    const { error } = await capabilityRoutesApi.save({
      nonprofitId,
      positions,
      assignments,
      routes: routesFromRows(nonprofitId, rows),
    });
    setSaving(false);
    if (error) {
      const code = (error as Error & { code?: string }).code ?? '';
      toast.error(
        /row-level security|PGRST116|42501/i.test(`${error.message} ${code}`)
          ? 'Only an owner or admin can change routing.'
          : error.message || 'Could not save routing.',
      );
      return;
    }
    toast.success('Routing saved.');
    await load();
  };

  if (saved === null) {
    return (
      <p style={{ fontFamily: typography.family, color: colors.textSecondary }}>
        Loading routing...
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <Card padding="lg" style={accentGlass(ROUTING_ACCENT, 'surface')}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h3
              style={{
                fontFamily: typography.serif,
                fontSize: '1.25rem',
                fontWeight: 800,
                margin: 0,
                color: colors.textPrimary,
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <Route size={18} color={ROUTING_ACCENT} aria-hidden />
              Routing
            </h3>
            <p
              style={{
                fontSize: '0.82rem',
                color: colors.textSecondary,
                margin: '0.35rem 0 0',
                maxWidth: '62ch',
              }}
            >
              Who owns, approves, and backs up each kind of work. A task carries its route from the
              moment it is created, so nobody decides on the day who should sign.
            </p>
          </div>
          {canEdit ? (
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!dirty || saving}
              data-testid="routing-save"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.65rem 1.25rem',
                border: 'none',
                borderRadius: radius.base,
                background: ROUTING_ACCENT,
                color: colors.white,
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: !dirty || saving ? 'not-allowed' : 'pointer',
                opacity: !dirty || saving ? 0.55 : 1,
              }}
            >
              <Save size={14} aria-hidden />
              {saving ? 'Saving...' : 'Save routing'}
            </button>
          ) : (
            <span
              data-testid="routing-readonly"
              style={{ fontSize: '0.78rem', color: colors.textSecondary }}
            >
              Only an owner or admin can change routing.
            </span>
          )}
        </div>
      </Card>

      {loadError ? (
        <div role="alert" style={{ color: colors.warningDark, fontSize: '0.85rem' }}>
          {loadError}
        </div>
      ) : null}

      <RoutingTable rows={rows} seats={seats} canEdit={canEdit} onChange={handleChange} />

      <div
        data-testid="routing-footer"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
          fontSize: '0.78rem',
          color: colors.textSecondary,
        }}
      >
        <span>
          {rows.length} routes · {needsPerson} {needsPerson === 1 ? 'needs' : 'need'} a person
          {belowFloor > 0 ? (
            <>
              {' '}
              · {belowFloor} teammate{belowFloor === 1 ? '' : 's'} cannot approve yet.{' '}
              <button
                type="button"
                onClick={onShowStaff}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: ROUTING_ACCENT,
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontSize: 'inherit',
                }}
              >
                Change roles in Staffing
              </button>
            </>
          ) : null}
        </span>
        <span>
          {savedStamp
            ? `Saved ${new Date(savedStamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. `
            : 'Not saved yet. '}
          Routes name seats, not people: when someone leaves, the seat keeps its route.
        </span>
      </div>
    </div>
  );
}
