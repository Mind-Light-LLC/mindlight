import React from 'react';
import { Shield } from 'lucide-react';
import { borders, colors, radius } from '@styles/tokens';
import { OPERATOR_ROLE_COPY, canDecideRoutedWork, effectiveOperatorRole } from '@lib/operatorRole';
import { staffWorkspaceAccessKind } from '../../utils/staffWorkspaceAccess';
import { StaffAccessCell } from './StaffAccessCell';
import {
  TEAM_ACCENT,
  staffGridColumns,
  staffImessageStatus,
  staffMayApproveLabel,
  type StaffMember,
} from './staffColumns';

/**
 * Tint a #rrggbb token to an rgba string. Keeps role chips and avatar rings token-derived
 * instead of appending raw alpha hex (e.g. `${color}18`) to a literal.
 */
const tint = (color: string, alpha: number): string =>
  `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`;

/**
 * Role identity palette, token-derived (spec critical fix). Gold marks leadership;
 * everyone else reads in the indigo workspace accent. No decorative green or teal:
 * green is reserved for the Active status dot and financial semantics only.
 */
const LEADERSHIP_ROLES = [
  'founder',
  'executive_director',
  'director',
  'admin',
  'board_member',
] as const;

const ROLE_COLORS: Record<string, string> = {
  founder: colors.gold,
  executive_director: colors.gold,
  director: colors.gold,
  admin: colors.gold,
  board_member: colors.gold,
  manager: TEAM_ACCENT,
  staff: TEAM_ACCENT,
  intern: TEAM_ACCENT,
  volunteer: colors.textTertiary,
};

/** Neutral fallback for an unknown role; never green, never an undefined value. */
const ROLE_FALLBACK = colors.textTertiary;

interface StaffRowProps {
  member: StaffMember;
  isOwner: boolean;
  canManageWorkspaceAccess: boolean;
  onSelect: () => void;
  onInvite: () => void;
}

/** One roster row aligned to Board 13: Name, Role, May approve, Phil on iMessage, Workspace, Admin. */
export function StaffRow({
  member: m,
  isOwner,
  canManageWorkspaceAccess,
  onSelect,
  onInvite,
}: StaffRowProps): JSX.Element {
  const roleColor = ROLE_COLORS[m.role ?? ''] || ROLE_FALLBACK;
  const approvalRole = effectiveOperatorRole(m);
  const decides = canDecideRoutedWork(approvalRole);
  const mayApprove = staffMayApproveLabel(m);
  const imessage = staffImessageStatus(m);
  const accessKind = staffWorkspaceAccessKind({
    role: m.role,
    dashboard_allowed_tabs: m.dashboard_allowed_tabs ?? null,
  });
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      style={{
        display: 'grid',
        gridTemplateColumns: staffGridColumns(isOwner),
        padding: '0.85rem 1.25rem',
        borderBottom: borders.subtle,
        alignItems: 'center',
        gap: '0.5rem',
        cursor: 'pointer',
        transition: 'background 0.15s ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = tint(TEAM_ACCENT, 0.05);
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          minWidth: 0,
        }}
      >
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: radius.full,
            background: tint(roleColor, 0.1),
            border: `2px solid ${tint(roleColor, 0.25)}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          {m.profiles?.avatar_url ? (
            <img
              src={m.profiles.avatar_url}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: roleColor }}>
              {(m.profiles?.full_name || m.full_name || '?')[0].toUpperCase()}
            </span>
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: '0.85rem',
              fontWeight: 600,
              color: colors.textPrimary,
            }}
          >
            {m.profiles?.full_name || m.full_name || 'Unknown'}
          </div>
          <div
            style={{
              fontSize: '0.7rem',
              color: colors.textSecondary,
              marginTop: '0.15rem',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {m.profiles?.email && <span>{m.profiles.email}</span>}
            {m.phone && <span>{m.phone}</span>}
            {!m.profiles?.email && !m.phone && (
              <span>{m.profile_id ? 'No contact info' : 'Not in the workspace yet'}</span>
            )}
          </div>
        </div>
      </div>

      <div>
        <span
          style={{
            padding: '0.25rem 0.55rem',
            borderRadius: radius.md,
            background: tint(roleColor, 0.1),
            color: roleColor,
            fontSize: '0.68rem',
            fontWeight: 700,
          }}
        >
          {(m.role || 'staff').replace(/_/g, ' ')}
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          minWidth: 0,
        }}
      >
        <span
          style={{
            fontSize: '0.78rem',
            color: decides ? colors.textPrimary : colors.textSecondary,
            fontWeight: decides ? 600 : 500,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {mayApprove}
        </span>
        {decides ? (
          <span
            data-testid="staff-approval-chip"
            title={`${OPERATOR_ROLE_COPY[approvalRole].label}: ${OPERATOR_ROLE_COPY[approvalRole].description}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              padding: '0.2rem 0.45rem',
              borderRadius: radius.md,
              background: tint(colors.gold, 0.12),
              color: colors.gold,
              fontSize: '0.62rem',
              fontWeight: 700,
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <Shield size={10} aria-hidden />
            {OPERATOR_ROLE_COPY[approvalRole].label}
          </span>
        ) : null}
      </div>

      <div>
        <span
          data-testid="staff-imessage-status"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.72rem',
            fontWeight: 600,
            color: imessage.verified ? colors.successDark : colors.textSecondary,
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: radius.full,
              background: imessage.verified ? colors.successBright : colors.textPlaceholder,
            }}
          />
          {imessage.label}
        </span>
      </div>

      <div>
        <StaffAccessCell
          profileId={m.profile_id}
          fullName={m.full_name}
          accessKind={accessKind}
          accent={TEAM_ACCENT}
          canInvite={canManageWorkspaceAccess}
          onInvite={onInvite}
        />
      </div>

      {isOwner && (
        <div>
          {LEADERSHIP_ROLES.includes((m.role || '') as (typeof LEADERSHIP_ROLES)[number]) ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                padding: '0.2rem 0.55rem',
                borderRadius: radius.md,
                background: colors.goldTint10,
                color: colors.goldDark,
                fontSize: '0.65rem',
                fontWeight: 700,
              }}
            >
              <Shield size={10} aria-hidden /> Yes
            </span>
          ) : (
            <span style={{ fontSize: '0.75rem', color: colors.textPlaceholder }}>No</span>
          )}
        </div>
      )}
    </div>
  );
}
