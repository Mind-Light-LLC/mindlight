import React, { useCallback, useState } from 'react';
import { grantsApi } from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { GRANT_WORKSPACE_TOKENS as T, URGENT } from '../grantWorkspaceTokens';
import type { RosterRow } from '../hooks/usePortfolioData';
import { initials, rosterDisplayName, UNASSIGNED_NAME } from './rosterDisplay';

export interface AssigneeSelectProps {
  applicationId: string;
  /** Current owner: a `nonprofit_team.id`, or null when unassigned. */
  assigneeId: string | null;
  roster: readonly RosterRow[];
  /** Refetch the portfolio after a successful write. */
  onChanged?: () => void;
}

/**
 * Set who carries this grant.
 *
 * The one control that makes the by-person Timeline reachable. Before it, nothing
 * in the product could write `assignee_id`, so every board grouped every grant
 * under Unassigned and the grouping looked broken rather than unused.
 *
 * Values are `nonprofit_team.id` (what the column is a foreign key to), never a
 * profile id. The write goes through `grantsApi.updateAssignee` under the signed
 * in user's RLS; a rejection is surfaced in place rather than swallowed, because
 * silently failing to assign would recreate the exact confusion this fixes.
 */
const AssigneeSelect: React.FC<AssigneeSelectProps> = ({
  applicationId,
  assigneeId,
  roster,
  onChanged,
}) => {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const assignable = roster.filter((member) => Boolean(member.id));
  const current = assigneeId ? assignable.find((member) => member.id === assigneeId) : undefined;
  const currentName = rosterDisplayName(current);

  const handleChange = useCallback(
    async (next: string) => {
      setSaving(true);
      setFailed(false);
      const { error } = await grantsApi.updateAssignee(applicationId, next === '' ? null : next);
      setSaving(false);
      if (error) {
        setFailed(true);
        return;
      }
      onChanged?.();
    },
    [applicationId, onChanged],
  );

  return (
    <span
      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
      // The card itself is a button; changing the owner must not also open it.
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <span
        aria-hidden="true"
        style={{
          width: '1.35rem',
          height: '1.35rem',
          borderRadius: '999px',
          background: T.goldSoft,
          color: T.gold,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '0.6rem',
          fontWeight: 700,
          flexShrink: 0,
        }}
      >
        {current ? initials(currentName) : '·'}
      </span>
      <CustomSelect
        variant="inline"
        aria-label="Grant owner"
        value={assigneeId ?? ''}
        disabled={saving || assignable.length === 0}
        onChange={(event) => void handleChange(event.target.value)}
        options={[
          { value: '', label: UNASSIGNED_NAME },
          ...assignable.map((member) => ({
            value: member.id as string,
            label: rosterDisplayName(member),
          })),
        ]}
        style={{
          maxWidth: '9rem',
        }}
      />
      {failed ? (
        <span role="alert" style={{ fontSize: '0.66rem', color: URGENT }}>
          Could not save
        </span>
      ) : null}
    </span>
  );
};

export default AssigneeSelect;
