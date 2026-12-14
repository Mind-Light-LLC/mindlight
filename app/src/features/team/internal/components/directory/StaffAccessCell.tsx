/**
 * The Workspace column for one directory row.
 *
 * Two different things share this cell because they answer the same question:
 * what access does this person have, and what would you do about it.
 *
 * For a member with an account it reports Full or Custom. For a ROSTER row, one
 * we listed from an organization's public staff page, there is no account and
 * therefore no access at all, so it carries the invite action instead. Before
 * this split the cell rendered "Full" for those rows, which claimed 35 people
 * who had never logged in were full members of the workspace.
 */
import React from 'react';
import { UserPlus } from 'lucide-react';

import { colors, radius, tint } from '@styles/tokens';

export interface StaffAccessCellProps {
  /** NULL means a roster entry: named, but not in the workspace. */
  profileId?: string | null;
  fullName?: string | null;
  accessKind: string;
  accent: string;
  canInvite: boolean;
  onInvite?: () => void;
}

export function StaffAccessCell({
  profileId,
  fullName,
  accessKind,
  accent,
  canInvite,
  onInvite,
}: StaffAccessCellProps): JSX.Element {
  if (!profileId) {
    return (
      <button
        type="button"
        onClick={onInvite}
        disabled={!canInvite}
        title={
          canInvite
            ? `Invite ${fullName || 'this person'} to the workspace`
            : 'Only an admin can invite'
        }
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.25rem',
          padding: '0.22rem 0.6rem',
          borderRadius: radius.md,
          fontSize: '0.65rem',
          fontWeight: 700,
          cursor: canInvite ? 'pointer' : 'not-allowed',
          border: `1px solid ${accent}`,
          background: 'transparent',
          color: accent,
          opacity: canInvite ? 1 : 0.5,
        }}
      >
        <UserPlus size={10} aria-hidden /> Invite
      </button>
    );
  }

  return (
    <span
      style={{
        display: 'inline-block',
        padding: '0.2rem 0.5rem',
        borderRadius: radius.md,
        fontSize: '0.65rem',
        fontWeight: 700,
        background: accessKind === 'full' ? tint(accent, 0.12) : tint(colors.warning, 0.14),
        color: accessKind === 'full' ? accent : colors.warningDark,
      }}
    >
      {accessKind === 'full' ? 'Full' : 'Custom'}
    </span>
  );
}
