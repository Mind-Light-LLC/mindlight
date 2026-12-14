import React from 'react';
import { ChevronDown, ChevronRight, Star, Users } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import {
  householdCreditNotes,
  householdSummaryLine,
  householdTotalLabel,
  memberSummaryLine,
  recordedAmount,
} from './householdCopy';
import type { HouseholdMemberView, HouseholdRollup } from './householdModel';

/**
 * One household as a single directory row, at the same density as a donor row.
 *
 * Collapsed it is a name, one muted context line, and the amount, exactly like
 * every other row in the Directory. Expanded it shows the people inside and the
 * soft-credit explanation. The amount always carries a label saying what it is,
 * because "recorded gifts" and "recorded plus attributed" are different numbers
 * and a household row is precisely where they get confused.
 */

const ROLE_LABEL: Record<string, string> = {
  primary: 'Primary',
  spouse: 'Spouse',
  member: 'Member',
};

function MemberSubRow({
  member,
  onSelect,
}: {
  member: HouseholdMemberView;
  onSelect: () => void;
}): JSX.Element {
  const name = member.donor?.name || member.donor?.email || member.donorKey;
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!member.donor}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        width: '100%',
        textAlign: 'left',
        background: 'transparent',
        border: 'none',
        borderRadius: radius.md,
        padding: '0.35rem 0.45rem',
        cursor: member.donor ? 'pointer' : 'default',
        fontFamily: 'inherit',
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.8rem',
            fontWeight: typography.bold,
            color: T.ink,
          }}
        >
          {member.isPrimary && <Star size={11} color={T.accent} aria-label="Primary" />}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {name}
          </span>
          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: T.muted }}>
            {ROLE_LABEL[member.role] ?? member.role}
          </span>
        </span>
        <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: T.muted }}>
          {memberSummaryLine(member.donor)}
        </span>
      </span>
    </button>
  );
}

export interface HouseholdRowProps {
  rollup: HouseholdRollup;
  expanded: boolean;
  onToggle: () => void;
  onManage: () => void;
  onSelectMember: (donorKey: string) => void;
}

export function HouseholdRow({
  rollup,
  expanded,
  onToggle,
  onManage,
  onSelectMember,
}: HouseholdRowProps): JSX.Element {
  const notes = householdCreditNotes(rollup);
  // Null when the household records no gifts at all. The muted line beside this
  // already says "no recorded gifts", so a "$0" here would be a second, weaker
  // claim about the same fact, and a wrong one.
  const amount = recordedAmount(rollup.recordedTotal, rollup.recordedGiftCount);
  return (
    <div
      data-testid="household-row"
      style={{
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: radius.lg,
        background: T.card,
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.7rem',
          width: '100%',
          padding: '0.7rem 0.9rem',
          background: 'transparent',
          border: 'none',
          borderRadius: radius.lg,
          cursor: 'pointer',
          textAlign: 'left',
          fontFamily: 'inherit',
        }}
      >
        <span
          aria-hidden
          style={{
            width: '30px',
            height: '30px',
            flexShrink: 0,
            borderRadius: radius.base,
            background: T.accentSoft,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Users size={15} color={T.accent} />
        </span>

        <span style={{ flex: 1, minWidth: 0 }}>
          <span
            style={{
              display: 'block',
              fontSize: '0.88rem',
              fontWeight: typography.bold,
              color: T.ink,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {rollup.name}
          </span>
          <span style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: T.muted }}>
            {householdSummaryLine(rollup)}
          </span>
        </span>

        <span style={{ flexShrink: 0, textAlign: 'right' }}>
          {amount ? (
            <>
              <span
                style={{
                  display: 'block',
                  fontSize: typography.md,
                  fontWeight: typography.extrabold,
                  color: T.ink,
                }}
              >
                {amount}
              </span>
              <span
                style={{ display: 'block', fontSize: '0.66rem', fontWeight: 700, color: T.muted }}
              >
                {householdTotalLabel(rollup)}
              </span>
            </>
          ) : (
            <span
              style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: T.faint }}
            >
              None recorded
            </span>
          )}
        </span>

        {expanded ? (
          <ChevronDown size={15} color={T.muted} aria-hidden />
        ) : (
          <ChevronRight size={15} color={T.muted} aria-hidden />
        )}
      </button>

      {expanded && (
        <div
          style={{
            padding: '0 0.9rem 0.7rem 3.3rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.15rem',
          }}
        >
          {rollup.members.map((member) => (
            <MemberSubRow
              key={member.memberRowId}
              member={member}
              onSelect={() => onSelectMember(member.donorKey)}
            />
          ))}

          {notes.map((note) => (
            <p
              key={note.slice(0, 24)}
              style={{
                margin: '0.3rem 0 0 0.45rem',
                fontSize: '0.72rem',
                fontWeight: 600,
                color: T.muted,
                lineHeight: 1.45,
              }}
            >
              {note}
            </p>
          ))}

          <button
            type="button"
            onClick={onManage}
            style={{
              alignSelf: 'flex-start',
              margin: '0.45rem 0 0 0.45rem',
              padding: '0.25rem 0.6rem',
              background: 'transparent',
              border: `1px solid ${T.borderStrong}`,
              borderRadius: radius.pill,
              color: T.accent,
              fontFamily: 'inherit',
              fontSize: '0.72rem',
              fontWeight: typography.bold,
              cursor: 'pointer',
            }}
          >
            Manage household
          </button>
        </div>
      )}
    </div>
  );
}

export default HouseholdRow;
