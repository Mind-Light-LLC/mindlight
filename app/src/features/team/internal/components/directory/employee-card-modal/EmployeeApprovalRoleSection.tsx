import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { teamApi } from '@api';
import { useToast } from '@components/ui/Toast';
import CustomSelect from '@components/ui/CustomSelect';
import {
  OPERATOR_ROLES,
  OPERATOR_ROLE_COPY,
  canDecideRoutedWork,
  effectiveOperatorRole,
  hasExplicitOperatorRole,
  isOperatorRole,
} from '@lib/operatorRole';

/**
 * The approval role on a teammate's card: the first screen that can SET
 * `nonprofit_team.operator_role`, the column RLS and the Edge gate already
 * enforce for routed decisions. Until this section existed the column had no
 * remedy in the product, which is why the human approver floor stayed off
 * (`ENFORCE_APPROVER_FLOOR_FOR_HUMANS`, flipped in the same change as this file).
 *
 * The write goes through `teamApi.updateMember` under the live UPDATE policy
 * (`can_manage_nonprofit_team_member`: tier <= 1, more senior than the target,
 * never yourself). The picker mirrors that in what it enables, but the policy is
 * the control; a refused write comes back as no row and is said in plain words.
 */

const ROLE_OPTIONS = OPERATOR_ROLES.map((role) => ({
  value: role,
  label: `${OPERATOR_ROLE_COPY[role].label} · ${OPERATOR_ROLE_COPY[role].description}`,
}));

/** PostgREST says "no rows" when RLS filters the update out; older paths say 42501. */
const isPolicyRefusal = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (code === 'PGRST116' || code === '42501') return true;
  return typeof message === 'string' && /row-level security/i.test(message);
};

export interface EmployeeApprovalRoleSectionProps {
  member: {
    id: string;
    role?: string | null;
    operator_role?: string | null;
    profile_id?: string | null;
  };
  /** The viewer may manage this member; the same flag that gates workspace access. */
  canManage: boolean;
  isSelf: boolean;
  onRefresh?: () => void;
}

export function EmployeeApprovalRoleSection({
  member,
  canManage,
  isSelf,
  onRefresh,
}: EmployeeApprovalRoleSectionProps): JSX.Element {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [override, setOverride] = useState<string | null>(null);
  const current = effectiveOperatorRole(override ? { ...member, operator_role: override } : member);
  const explicit = override !== null || hasExplicitOperatorRole(member);
  const copy = OPERATOR_ROLE_COPY[current];
  const editable = canManage && !isSelf && Boolean(member.profile_id);

  const reason = isSelf
    ? 'You cannot change your own role. Another owner or admin can.'
    : !member.profile_id
      ? 'Roles apply once this person joins the workspace.'
      : !canManage
        ? 'Only an owner or admin can change this.'
        : null;

  const handleChange = async (next: string) => {
    if (!isOperatorRole(next) || next === current || saving) return;
    setSaving(true);
    try {
      const res = await teamApi.updateMember(member.id, { operator_role: next });
      if (res.error) throw res.error;
      setOverride(next);
      toast.success(`Approval role set to ${OPERATOR_ROLE_COPY[next].label}.`);
      onRefresh?.();
    } catch (error) {
      toast.error(
        isPolicyRefusal(error)
          ? 'Only someone more senior than this person can change their approval role.'
          : error instanceof Error && error.message
            ? error.message
            : 'Could not change the approval role.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Approval role"
      style={{
        marginTop: '1.5rem',
        padding: '1rem 1.25rem',
        background: 'rgba(212, 175, 55, 0.05)',
        borderRadius: '16px',
        border: '1px solid rgba(212, 175, 55, 0.18)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
        <ShieldCheck size={16} color="var(--ml-color-accent-gold, #8b6c2f)" aria-hidden />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.9rem',
              fontWeight: 700,
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            Approval role
            <span
              data-testid="approval-role-current"
              style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                padding: '0.15rem 0.5rem',
                borderRadius: '999px',
                background: 'rgba(212, 175, 55, 0.14)',
                color: 'var(--ml-color-accent-gold, #8b6c2f)',
              }}
            >
              {copy.label}
            </span>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 500,
                color: 'var(--ml-color-text-muted, #888)',
              }}
            >
              {explicit
                ? 'set for this person'
                : `from their ${(member.role || 'staff').replace(/_/g, ' ')} role`}
            </span>
          </div>
          <div
            style={{
              fontSize: '0.75rem',
              color: 'var(--ml-color-text-muted, #888)',
              marginTop: '0.2rem',
            }}
          >
            {copy.description}
            {!canDecideRoutedWork(current)
              ? ' Work routed to them waits for an approver.'
              : ' They may decide work routed to them.'}
          </div>
        </div>
      </div>

      {editable ? (
        <CustomSelect
          id={`approval-role-${member.id}`}
          aria-label="Approval role"
          value={current}
          options={ROLE_OPTIONS}
          disabled={saving}
          onChange={(e) => void handleChange(e.target.value)}
          style={{ width: '100%' }}
        />
      ) : (
        <div
          data-testid="approval-role-reason"
          style={{ fontSize: '0.75rem', color: 'var(--ml-color-text-muted, #888)' }}
        >
          {reason}
        </div>
      )}
    </section>
  );
}
