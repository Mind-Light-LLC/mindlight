import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Calendar, DollarSign, Pause, Pencil, Play, Trash2, Users } from 'lucide-react';
import { accentGlass } from '@styles/accentGlass';
import { GlassButton, UtilityTooltip } from '@components/ui/glass';
import { colors, typography } from '@styles/tokens';
import { getCampaignLinkedProgramId } from '../utils/getCampaignLinkedProgramId';
import { ProgramMapStatus } from '../components/ProgramMapStatus';
import { ProgramStaffStatus } from '../components/ProgramStaffStatus';
import { resolveProgramStaffing, type RosterMember } from '../utils/programStaff';
import { ProgramFinancialHealthStrip } from './ProgramFinancialHealthStrip';
import { ProgramCardCampaigns, type CampaignRowModel } from './ProgramCardCampaigns';
import type { ProgramFinancials, ProgramHealth } from '../utils/programFinancialHealth';

const ACCENT = colors.successDark;
const INK = 'var(--ml-color-text-primary, #111827)';
const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';
const DANGER = 'var(--ml-color-danger, #b91c1c)';
const LINE = 'var(--ml-color-border-subtle, rgba(0, 0, 0, 0.1))';

const STATUS_PALETTE: Record<string, string> = {
  active: colors.successBright,
  planning: colors.warning,
  paused: 'var(--ml-color-text-muted)',
  completed: '#059669',
};

export type ProgramCardModel = {
  id: string;
  name: string;
  description?: string | null;
  status?: string | null;
  budget?: number | null;
  color?: string | null;
  location?: string | null;
  staff_count?: number | null;
  beneficiaries_served?: number | null;
  places_filled?: number | null;
  capacity?: number | null;
  weekly_note?: string | null;
  assigned_staff?: unknown;
  lead_team_member_id?: string | null;
  frequency?: string | null;
  cover_image_url?: string | null;
  category?: string | null;
  category_other?: string | null;
  icon_id?: string | null;
  workspace_config?: unknown;
};

function formatPlacesLine(p: ProgramCardModel): string {
  const filled = typeof p.places_filled === 'number' ? p.places_filled.toLocaleString() : null;
  const cap = typeof p.capacity === 'number' ? p.capacity.toLocaleString() : null;
  if (filled && cap) return `${filled} of ${cap} places filled`;
  if (filled) return `${filled} places filled · capacity not recorded`;
  if (cap) return `Capacity ${cap} · places filled not recorded`;
  return 'Place counts not recorded';
}

function formatWeeklyLine(program: ProgramCardModel): string {
  return typeof program.weekly_note === 'string' && program.weekly_note.trim() !== ''
    ? program.weekly_note.trim()
    : 'No weekly update recorded.';
}

const pillBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  padding: '0.38rem 0.72rem',
  minHeight: '32px',
  borderRadius: '999px',
  border: `1px solid ${LINE}`,
  background: 'transparent',
  color: INK,
  fontSize: '0.76rem',
  fontWeight: 600,
  cursor: 'pointer',
};

const headerRowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: '0.5rem',
};
const titleStyle: React.CSSProperties = {
  fontFamily: typography.serif,
  fontSize: '1.2rem',
  fontWeight: '600',
  color: INK,
  margin: 0,
};
const descStyle: React.CSSProperties = {
  fontSize: '0.82rem',
  color: INK,
  lineHeight: '1.5',
  margin: '0.5rem 0 1rem',
  display: '-webkit-box',
  WebkitLineClamp: 3,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
};
const metaRowStyle: React.CSSProperties = {
  display: 'flex',
  gap: '1rem',
  flexWrap: 'wrap',
  fontSize: '0.78rem',
  color: INK_MUTED,
};
const servedBoxStyle: React.CSSProperties = {
  marginTop: '1rem',
  padding: '0.6rem 1rem',
  background: colors.successTint08,
  borderRadius: '10px',
  fontSize: '0.82rem',
  fontWeight: '600',
  color: ACCENT,
};
const actionRowStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.45rem',
  alignItems: 'center',
  marginTop: '0.6rem',
  paddingTop: '0.6rem',
  borderTop: `1px solid ${LINE}`,
};

export interface ProgramCardProps {
  program: ProgramCardModel;
  campaigns?: CampaignRowModel[];
  canManage?: boolean;
  isOnMap?: boolean;
  roster?: RosterMember[];
  onEdit?: (p: ProgramCardModel) => void;
  onArchive?: (p: ProgramCardModel) => void;
  onDelete?: (p: ProgramCardModel) => void;
  onOpenRoster?: (_programId: string) => void;
  financials?: ProgramFinancials & { health: ProgramHealth };
}

/**
 * Operational program card with direct in-place management (Edit program via
 * ProgramBlueprintSheet, persisted Pause/Resume, two-step Delete, and optional
 * roster jump) so operators never leave the v8 card grid for a legacy subpage.
 */
export const ProgramCard = ({
  program,
  campaigns = [],
  canManage = false,
  financials,
  isOnMap = false,
  roster = [],
  onEdit,
  onArchive,
  onDelete,
  onOpenRoster,
}: ProgramCardProps) => {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  useEffect(() => setConfirmingDelete(false), [program.id]);

  const fmtBudget =
    typeof program.budget === 'number' && Number.isFinite(program.budget)
      ? `$${program.budget.toLocaleString()}`
      : 'Not set';
  const linkedCampaigns = campaigns.filter(
    (c) =>
      getCampaignLinkedProgramId({
        ...c,
        program_id: c.program_id ?? undefined,
        linked_program_id: c.linked_program_id ?? undefined,
      }) === program.id,
  );

  const desc = typeof program.description === 'string' ? program.description : '';
  const statusKey = typeof program.status === 'string' ? program.status.trim().toLowerCase() : '';
  const isPaused = statusKey === 'paused';
  const statusColor = STATUS_PALETTE[statusKey] || colors.textTertiary;
  const statusLabel =
    statusKey === 'active' ? 'LIVE' : statusKey ? statusKey.toUpperCase() : 'STATUS UNKNOWN';

  const primaryAction =
    canManage && onEdit
      ? { label: 'Edit program', Icon: Pencil, onClick: () => onEdit(program) }
      : onOpenRoster
        ? { label: 'Open roster', Icon: Users, onClick: () => onOpenRoster(program.id) }
        : null;
  const showSecondaryRoster = Boolean(canManage && onEdit && onOpenRoster);
  const showActionRow = Boolean(showSecondaryRoster || (canManage && (onArchive || onDelete)));

  return (
    <motion.div
      whileHover={{ y: -2 }}
      style={{ ...accentGlass(ACCENT, 'surface'), borderRadius: '22px', overflow: 'hidden' }}
    >
      <div style={{ padding: '18px 20px' }}>
        <div style={headerRowStyle}>
          <h3 style={titleStyle}>{program.name}</h3>
          <span style={{ fontSize: '0.7rem', fontWeight: '700', color: statusColor }}>
            {statusLabel}
          </span>
        </div>

        <div style={{ fontSize: '0.82rem', color: INK_MUTED, lineHeight: 1.45 }}>
          {formatPlacesLine(program)}
        </div>
        <div
          style={{ fontSize: '0.8rem', color: INK, marginTop: '0.35rem', marginBottom: '0.5rem' }}
        >
          {formatWeeklyLine(program)}
        </div>

        {desc ? (
          <p title={desc} style={descStyle}>
            {desc}
          </p>
        ) : null}

        <div style={metaRowStyle}>
          <ProgramMapStatus location={program.location} onMap={isOnMap} />
          <ProgramStaffStatus staffing={resolveProgramStaffing(program, roster)} />
          <UtilityTooltip content="Budget recorded on this program. It is not spend to date, and not linked to campaign funding.">
            <span tabIndex={0} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <DollarSign size={13} /> {fmtBudget}
            </span>
          </UtilityTooltip>
          {program.frequency ? (
            <UtilityTooltip content="How often this program runs. Drives cadence on the map and in reports.">
              <span tabIndex={0} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <Calendar size={13} /> {program.frequency}
              </span>
            </UtilityTooltip>
          ) : null}
        </div>

        {financials ? <ProgramFinancialHealthStrip financials={financials} /> : null}

        {(program.beneficiaries_served ?? 0) > 0 ? (
          <div style={servedBoxStyle}>
            <UtilityTooltip content="People this program reports serving. Confirm against source records before using this figure in a report.">
              <span tabIndex={0}>
                {Number(program.beneficiaries_served).toLocaleString()} beneficiaries served
              </span>
            </UtilityTooltip>
          </div>
        ) : null}

        {linkedCampaigns.length > 0 && (
          <ProgramCardCampaigns campaigns={linkedCampaigns} programId={program.id} />
        )}

        {primaryAction ? (
          <div style={{ marginTop: linkedCampaigns.length > 0 ? '1rem' : '0.65rem' }}>
            <GlassButton
              tone="accent"
              accentHex={ACCENT}
              size="sm"
              fullWidth
              onClick={primaryAction.onClick}
            >
              <primaryAction.Icon size={14} aria-hidden="true" /> {primaryAction.label}
            </GlassButton>
          </div>
        ) : null}

        {showActionRow ? (
          <div style={actionRowStyle}>
            {showSecondaryRoster && onOpenRoster ? (
              <button type="button" onClick={() => onOpenRoster(program.id)} style={pillBtnStyle}>
                <Users size={12} aria-hidden="true" /> Open roster
              </button>
            ) : null}

            {canManage && onArchive ? (
              <button type="button" onClick={() => onArchive(program)} style={pillBtnStyle}>
                {isPaused ? (
                  <Play size={12} aria-hidden="true" />
                ) : (
                  <Pause size={12} aria-hidden="true" />
                )}
                {isPaused ? ' Resume' : ' Pause'}
              </button>
            ) : null}

            {canManage && onDelete ? (
              confirmingDelete ? (
                <span
                  role="group"
                  aria-label={`Confirm deleting ${program.name}`}
                  style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}
                >
                  <button
                    type="button"
                    onClick={() => (setConfirmingDelete(false), onDelete(program))}
                    style={{ ...pillBtnStyle, color: DANGER, borderColor: DANGER }}
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    style={{ ...pillBtnStyle, color: INK_MUTED }}
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  style={{ ...pillBtnStyle, color: DANGER }}
                >
                  <Trash2 size={12} aria-hidden="true" /> Delete
                </button>
              )
            ) : null}
          </div>
        ) : null}
      </div>
    </motion.div>
  );
};
