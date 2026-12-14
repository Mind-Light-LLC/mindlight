import React from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import { GRANT_WORKSPACE_TOKENS as T } from '../../grantWorkspaceTokens';
import { deadlineCountdown } from '../../portfolio/statusModel';
import type {
  GrantApplicationMilestone,
  GrantMilestoneStatus,
  UpdateGrantMilestonePatch,
} from '@api';

/**
 * One milestone in the Timeline: title, a due-date countdown (via the shared
 * `deadlineCountdown` helper), the owner (avatar initials + name, or an honest
 * "former member" / "Unassigned" state), a status control, and edit/remove
 * controls. Pure presentational row; all writes are delegated to the parent via
 * callbacks. No `any`; no data access here.
 */

/** Owner display resolved by the parent from the org roster. */
export interface MilestoneOwnerView {
  /** Display name, or null when unassigned. */
  name: string | null;
  /** True when the owner id is set but not in the current roster. */
  former: boolean;
}

export interface MilestoneRowProps {
  milestone: GrantApplicationMilestone;
  owner: MilestoneOwnerView;
  /** Roster options for the owner dropdown: profile id + label. */
  ownerOptions: ReadonlyArray<{ profileId: string; name: string }>;
  disabled?: boolean;
  /** True when this row is first in the list (disables Move up). */
  isFirst?: boolean;
  /** True when this row is last in the list (disables Move down). */
  isLast?: boolean;
  onPatch: (id: string, patch: UpdateGrantMilestonePatch) => void;
  onRemove: (id: string) => void;
  onMoveUp?: (id: string) => void;
  onMoveDown?: (id: string) => void;
}

const STATUS_OPTIONS: ReadonlyArray<{ value: GrantMilestoneStatus; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
  { value: 'skipped', label: 'Skipped' },
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function ownerLabel(owner: MilestoneOwnerView): string {
  if (owner.name) return owner.name;
  if (owner.former) return 'Former member';
  return 'Unassigned';
}

const fieldStyle: React.CSSProperties = {
  background: T.card,
  color: T.ink,
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '0.5rem',
  padding: '0.3rem 0.5rem',
  fontSize: '0.78rem',
  fontFamily: T.font,
};

const moveButtonStyle = (off: boolean): React.CSSProperties => ({
  background: T.card,
  color: off ? T.borderSubtle : T.muted,
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '0.4rem',
  padding: '0.2rem 0.4rem',
  fontSize: '0.7rem',
  lineHeight: 1,
  cursor: off ? 'default' : 'pointer',
});

const MilestoneRow: React.FC<MilestoneRowProps> = ({
  milestone,
  owner,
  ownerOptions,
  disabled = false,
  isFirst = false,
  isLast = false,
  onPatch,
  onRemove,
  onMoveUp,
  onMoveDown,
}) => {
  const countdown = deadlineCountdown(milestone.due_date);
  const label = ownerLabel(owner);

  return (
    <li
      aria-label={`Milestone: ${milestone.title}`}
      style={{
        background: T.card,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: '0.75rem',
        boxShadow: T.shadowSoft,
        padding: '0.85rem 1rem',
        fontFamily: T.font,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.55rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: T.ink, fontSize: '0.9rem', fontWeight: 600 }}>{milestone.title}</div>
          {milestone.description && (
            <div style={{ color: T.muted, fontSize: '0.76rem', marginTop: '0.15rem' }}>
              {milestone.description}
            </div>
          )}
        </div>
        <span
          aria-label={`Due: ${countdown.label}`}
          style={{
            color: countdown.overdue ? T.gold : T.muted,
            fontSize: '0.74rem',
            whiteSpace: 'nowrap',
          }}
        >
          {countdown.label}
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <div
          role="group"
          aria-label={`Reorder ${milestone.title}`}
          style={{ display: 'inline-flex', gap: '0.2rem' }}
        >
          <button
            type="button"
            aria-label={`Move ${milestone.title} earlier`}
            disabled={disabled || isFirst}
            onClick={() => onMoveUp?.(milestone.id)}
            style={moveButtonStyle(disabled || isFirst)}
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={`Move ${milestone.title} later`}
            disabled={disabled || isLast}
            onClick={() => onMoveDown?.(milestone.id)}
            style={moveButtonStyle(disabled || isLast)}
          >
            ↓
          </button>
        </div>
        <span
          aria-hidden="true"
          style={{
            width: '1.7rem',
            height: '1.7rem',
            borderRadius: '999px',
            background: owner.former || !owner.name ? T.bgSurface : T.goldSoft,
            color: owner.former || !owner.name ? T.muted : T.gold,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.66rem',
            fontWeight: 700,
          }}
        >
          {owner.name ? initials(owner.name) : owner.former ? '!' : '?'}
        </span>

        <label style={{ color: T.muted, fontSize: '0.72rem' }}>
          <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>
            Owner for {milestone.title}
          </span>
          <CustomSelect
            aria-label={`Owner for ${milestone.title}`}
            value={milestone.owner_profile_id ?? ''}
            disabled={disabled}
            onChange={(e) =>
              onPatch(milestone.id, { owner_profile_id: e.target.value ? e.target.value : null })
            }
            style={fieldStyle}
          >
            <option value="">Unassigned</option>
            {owner.former && milestone.owner_profile_id && (
              <option value={milestone.owner_profile_id}>{label} (former member)</option>
            )}
            {ownerOptions.map((opt) => (
              <option key={opt.profileId} value={opt.profileId}>
                {opt.name}
              </option>
            ))}
          </CustomSelect>
        </label>

        <CustomSelect
          aria-label={`Status for ${milestone.title}`}
          value={milestone.status}
          disabled={disabled}
          onChange={(e) =>
            onPatch(milestone.id, { status: e.target.value as GrantMilestoneStatus })
          }
          style={fieldStyle}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </CustomSelect>

        <button
          type="button"
          aria-label={`Remove ${milestone.title}`}
          disabled={disabled}
          onClick={() => onRemove(milestone.id)}
          style={{
            marginLeft: 'auto',
            background: T.card,
            color: T.muted,
            border: `1px solid ${T.borderSubtle}`,
            borderRadius: '0.5rem',
            padding: '0.3rem 0.6rem',
            fontSize: '0.74rem',
            fontWeight: 500,
            cursor: disabled ? 'default' : 'pointer',
          }}
        >
          Remove
        </button>
      </div>
    </li>
  );
};

export default MilestoneRow;
