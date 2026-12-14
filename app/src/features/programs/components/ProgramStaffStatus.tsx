/**
 * ProgramStaffStatus — who runs this program, not how many.
 *
 * Sibling of ProgramMapStatus and the same discipline: a number nobody can be
 * traced to is not a fact about the program. When people are assigned it names
 * them; when only a typed count exists it shows the count and says it is
 * unattributed, so the gap is visible instead of implied.
 */
import { Users } from 'lucide-react';
import { colors } from '@styles/tokens';
import type { ProgramStaffing } from '../utils/programStaff';

const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';

/** Names shown inline before collapsing to "+N". Two keeps the meta row short. */
const INLINE_LIMIT = 2;

export interface ProgramStaffStatusProps {
  staffing: ProgramStaffing;
}

export function ProgramStaffStatus({ staffing }: ProgramStaffStatusProps) {
  const { members, count, countIsAttributed } = staffing;
  if (count === 0 && members.length === 0) return null;

  if (!countIsAttributed) {
    return (
      <span
        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: INK_MUTED }}
        title="This number was typed in. Edit the program to assign the people who actually run it."
      >
        <Users size={13} aria-hidden="true" />
        {count} staff
        <span
          style={{
            fontSize: '0.68rem',
            fontWeight: 700,
            letterSpacing: '0.03em',
            textTransform: 'uppercase',
            opacity: 0.75,
          }}
        >
          unassigned
        </span>
      </span>
    );
  }

  // The lead reads first: "who do I ask" is the question this line answers.
  const ordered = staffing.lead
    ? [staffing.lead, ...members.filter((m) => m.id !== staffing.lead?.id)]
    : members;
  const shown = ordered.slice(0, INLINE_LIMIT);
  const overflow = ordered.length - shown.length;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.3rem',
        color: colors.successDark,
      }}
      title={ordered.map((m) => (m.title ? `${m.name} (${m.title})` : m.name)).join(', ')}
    >
      <Users size={13} aria-hidden="true" />
      {shown.map((m) => (m.id === staffing.lead?.id ? `${m.name} (lead)` : m.name)).join(', ')}
      {overflow > 0 ? ` +${overflow}` : ''}
    </span>
  );
}
