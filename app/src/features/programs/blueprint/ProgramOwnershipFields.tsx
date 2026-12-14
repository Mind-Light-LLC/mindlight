/**
 * ProgramOwnershipFields — who works on this program, and who to ask about it.
 *
 * There was no way to do either. `ProgramWizard` held the only staff picker in
 * the product and it is mounted NOWHERE: `openProgramWizard` opens the Blueprint
 * sheet, so `StaffSelectionDropdown` has been unreachable code. That is why
 * `assigned_staff` is empty on every program in every org, and why `staff_count`
 * was always the hand-typed fallback. The picker lives here now, in the sheet
 * that actually opens.
 *
 * One control, not two. It used to ask separately for a point of contact,
 * chosen from the people the picker above had just collected, which is asking
 * twice for one answer. `toCreateData` now takes the first person assigned as
 * the contact, so `lead_team_member_id` keeps the singular meaning routing
 * needs without a second question. Unassigning that person still clears the
 * stale claim; an explicit lead set by another surface still wins on save.
 *
 *   assigned_staff        the people who run it. Plural. Order matters: the
 *                         first is the one to ask.
 *   lead_team_member_id   derived, not asked for.
 */
import React from 'react';
import type { RosterMember } from '../utils/programStaff';
import { rosterMemberName } from '../utils/programStaff';

export interface ProgramOwnershipFieldsProps {
  roster: RosterMember[];
  assignedStaff: string[];
  leadTeamMemberId: string | null;
  onChange: (patch: { assigned_staff?: string[]; lead_team_member_id?: string | null }) => void;
  labelStyle: React.CSSProperties;
  fieldStyle: React.CSSProperties;
  accent: string;
}

export function ProgramOwnershipFields({
  roster,
  assignedStaff,
  leadTeamMemberId,
  onChange,
  labelStyle,
  fieldStyle,
  accent,
}: ProgramOwnershipFieldsProps): JSX.Element {
  if (roster.length === 0) {
    return (
      <div style={fieldStyle}>
        <span style={labelStyle}>Who runs this</span>
        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ml-color-text-muted)' }}>
          No one on your team yet. Invite people in Team, then come back and assign them.
        </p>
      </div>
    );
  }

  const toggle = (memberId: string) => {
    const next = assignedStaff.includes(memberId)
      ? assignedStaff.filter((id) => id !== memberId)
      : [...assignedStaff, memberId];
    // Unassigning the lead must clear the lead. Leaving a lead who no longer
    // works on the program is exactly the kind of stale claim this cell removes.
    const leadStillAssigned = leadTeamMemberId && next.includes(leadTeamMemberId);
    onChange({
      assigned_staff: next,
      lead_team_member_id: leadStillAssigned ? leadTeamMemberId : null,
    });
  };

  return (
    <>
      <div style={fieldStyle}>
        <span style={labelStyle}>Who runs this</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {roster.map((member) => {
            const selected = assignedStaff.includes(member.id);
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => toggle(member.id)}
                aria-pressed={selected}
                style={{
                  minHeight: '36px',
                  padding: '0.35rem 0.7rem',
                  borderRadius: '999px',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  border: `1px solid ${selected ? accent : 'var(--ml-color-border-subtle, rgba(0,0,0,0.12))'}`,
                  background: selected ? accent : 'transparent',
                  color: selected ? '#fff' : 'var(--ml-color-text-primary, #111827)',
                }}
              >
                {rosterMemberName(member)}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
