import React, { useMemo, useState } from 'react';
import { Plus, Star, X } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import CustomSelect from '@components/ui/CustomSelect';
import {
  addDonorHouseholdMember,
  removeDonorHouseholdMember,
  updateDonorHousehold,
  updateDonorHouseholdMemberRole,
  type DonorHouseholdMember,
} from '@api';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { memberSummaryLine } from './householdCopy';
import type { HouseholdDonor } from './householdModel';

/**
 * Who is in a household, and which one of them the org writes to.
 *
 * ONE SOURCE OF TRUTH FOR "PRIMARY". The primary is the household's
 * `primary_donor_key` and nothing else. `member_role` is a descriptive label
 * (spouse, member) that this editor never uses to decide who is primary, so the
 * two can never disagree.
 *
 * ADDING A MEMBER MOVES NO DATA. A membership row points at a donor key; it does
 * not merge, rewrite, or reassign a single gift. Removing one is equally inert.
 */

const ROLE_OPTIONS = [
  { value: 'spouse', label: 'Spouse' },
  { value: 'member', label: 'Member' },
];

const MAX_SUGGESTIONS = 6;

export interface HouseholdMemberEditorProps {
  nonprofitId: string;
  householdId: string;
  primaryDonorKey: string | null;
  members: DonorHouseholdMember[];
  donorsByKey: Map<string, HouseholdDonor>;
  allDonors: HouseholdDonor[];
  onChanged: () => Promise<void> | void;
  onError: (message: string) => void;
}

export function HouseholdMemberEditor({
  nonprofitId,
  householdId,
  primaryDonorKey,
  members,
  donorsByKey,
  allDonors,
  onChanged,
  onError,
}: HouseholdMemberEditorProps): JSX.Element {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const memberKeys = useMemo(() => new Set(members.map((m) => m.donor_key)), [members]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return allDonors
      .filter(
        (d) =>
          !memberKeys.has(d.id) &&
          (d.name.toLowerCase().includes(q) || d.email.toLowerCase().includes(q)),
      )
      .slice(0, MAX_SUGGESTIONS);
  }, [allDonors, memberKeys, query]);

  const run = async (action: () => Promise<{ error: { message: string } | null }>) => {
    setBusy(true);
    const { error } = await action();
    if (error) onError(error.message);
    else await onChanged();
    setBusy(false);
  };

  const iconButton = (): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '24px',
    height: '24px',
    flexShrink: 0,
    background: 'transparent',
    border: 'none',
    borderRadius: radius.md,
    cursor: busy ? 'not-allowed' : 'pointer',
  });

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <h4
        style={{
          margin: 0,
          fontSize: typography.xs,
          fontWeight: typography.bold,
          textTransform: 'uppercase',
          letterSpacing: typography.wide,
          color: T.muted,
        }}
      >
        People in this household
      </h4>

      {members.length === 0 && (
        <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 600, color: T.muted }}>
          No one is in this household yet.
        </p>
      )}

      {members.map((member) => {
        const donor = donorsByKey.get(member.donor_key) ?? null;
        const isPrimary = primaryDonorKey === member.donor_key;
        return (
          <div
            key={member.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.45rem 0.6rem',
              border: `1px solid ${T.borderSubtle}`,
              borderRadius: radius.md,
              background: T.card,
            }}
          >
            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: 'block',
                  fontSize: '0.8rem',
                  fontWeight: typography.bold,
                  color: T.ink,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {donor?.name || donor?.email || member.donor_key}
              </span>
              <span
                style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: T.muted }}
              >
                {memberSummaryLine(donor)}
              </span>
            </span>

            <CustomSelect
              value={member.member_role === 'spouse' ? 'spouse' : 'member'}
              options={ROLE_OPTIONS}
              aria-label={`Role for ${donor?.name || member.donor_key}`}
              disabled={busy}
              onChange={(e) => run(() => updateDonorHouseholdMemberRole(member.id, e.target.value))}
              style={{ width: '108px', flexShrink: 0 }}
            />

            <button
              type="button"
              disabled={busy || isPrimary}
              title={isPrimary ? 'This is the primary contact' : 'Make primary contact'}
              aria-label={isPrimary ? 'Primary contact' : `Make ${member.donor_key} primary`}
              onClick={() =>
                run(() =>
                  updateDonorHousehold(householdId, { primary_donor_key: member.donor_key }),
                )
              }
              style={iconButton()}
            >
              <Star
                size={13}
                color={isPrimary ? T.accent : T.faint}
                fill={isPrimary ? T.accent : 'none'}
              />
            </button>

            <button
              type="button"
              disabled={busy}
              aria-label={`Remove ${donor?.name || member.donor_key} from this household`}
              onClick={() => run(() => removeDonorHouseholdMember(member.id))}
              style={iconButton()}
            >
              <X size={13} color={T.muted} />
            </button>
          </div>
        );
      })}

      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Add someone: search the donor list"
        aria-label="Search donors to add to this household"
        style={{
          marginTop: '0.15rem',
          padding: '0.45rem 0.6rem',
          border: `1px solid ${T.borderSubtle}`,
          borderRadius: radius.md,
          background: T.bgSurface,
          color: T.ink,
          fontFamily: 'inherit',
          fontSize: '0.78rem',
          fontWeight: 600,
        }}
      />

      {query.trim() && suggestions.length === 0 && (
        <p style={{ margin: 0, fontSize: '0.74rem', fontWeight: 600, color: T.muted }}>
          No donor matches that, or they are already in this household.
        </p>
      )}

      {suggestions.map((donor) => (
        <button
          key={donor.id}
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const res = await addDonorHouseholdMember({
                nonprofit_id: nonprofitId,
                household_id: householdId,
                donor_key: donor.id,
                member_role: 'member',
              });
              setQuery('');
              return { error: res.error };
            })
          }
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.4rem 0.6rem',
            background: 'transparent',
            border: `1px dashed ${T.borderStrong}`,
            borderRadius: radius.md,
            cursor: busy ? 'not-allowed' : 'pointer',
            textAlign: 'left',
            fontFamily: 'inherit',
          }}
        >
          <Plus size={12} color={T.accent} aria-hidden />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: T.ink }}>
              {donor.name || donor.email || donor.id}
            </span>
            <span style={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, color: T.muted }}>
              {memberSummaryLine(donor)}
            </span>
          </span>
        </button>
      ))}
    </section>
  );
}

export default HouseholdMemberEditor;
