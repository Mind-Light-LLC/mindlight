import React from 'react';
import { UserPlus, Search, Send, Sparkles } from 'lucide-react';
import { Card } from '@components/ui/Card';
import { accentGlass } from '@styles/accentGlass';
import { borders, colors, radius, typography } from '@styles/tokens';

/** Indigo workspace accent shared across the Team glass surfaces (spec). */
const TEAM_ACCENT = 'var(--team-accent, #6366f1)';

/**
 * Tint a #rrggbb token to an rgba string so the invite buttons and search field
 * read in the indigo accent without raw alpha-hex literals.
 */
const tint = (color: string, alpha: number): string =>
  `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`;

export interface DirectoryToolbarProps {
  staffCount: number;
  volunteerCount: number;
  /**
   * The roster on screen. Decided by the Team sub-tab since D1.5c; this
   * toolbar used to carry a Staff / Volunteers LiquidTabs strip of its own,
   * which was a fourth navigation layer under the workspace's sub-tab row.
   * Only the invite button and the search placeholder still depend on it.
   */
  table: 'staff' | 'volunteers';
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  canInviteMembers: boolean;
  setIsTeamInviteOpen: (open: boolean) => void;
  setIsInviteOpen: (open: boolean) => void;
  /**
   * Governed Draft-with-Phil handoff. Rendered only when the owner threads it in
   * (Phil has a write affordance for `team` and the viewer can invite members).
   * Opens the existing `open-phil` chat handoff; introduces no new action.
   */
  onDraftWithPhil?: () => void;
}

const inviteButtonBase: React.CSSProperties = {
  padding: '0.65rem 1.25rem',
  border: 'none',
  borderRadius: radius.base,
  color: colors.white,
  fontSize: '0.82rem',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '0.45rem',
};

const DirectoryToolbar = ({
  staffCount,
  volunteerCount,
  table,
  searchQuery,
  setSearchQuery,
  canInviteMembers,
  setIsTeamInviteOpen,
  setIsInviteOpen,
  onDraftWithPhil,
}: DirectoryToolbarProps) => {
  return (
    <Card padding="lg" style={accentGlass(TEAM_ACCENT, 'surface')}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h3
              style={{
                fontFamily: typography.serif,
                fontSize: '1.25rem',
                fontWeight: 800,
                margin: 0,
                color: colors.textPrimary,
              }}
            >
              People directory
            </h3>
            <p style={{ fontSize: '0.82rem', color: colors.textSecondary, margin: '0.35rem 0 0' }}>
              {staffCount} staff · {volunteerCount} volunteers
            </p>
          </div>
          {canInviteMembers && (
            <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0, flexWrap: 'wrap' }}>
              {onDraftWithPhil && (
                <button
                  type="button"
                  onClick={onDraftWithPhil}
                  style={{
                    ...inviteButtonBase,
                    background: tint(TEAM_ACCENT, 0.1),
                    color: TEAM_ACCENT,
                    border: `1px solid ${tint(TEAM_ACCENT, 0.28)}`,
                  }}
                >
                  <Sparkles size={16} aria-hidden /> Draft with Phil
                </button>
              )}
              {table === 'staff' && (
                <button
                  type="button"
                  onClick={() => setIsTeamInviteOpen(true)}
                  style={{
                    ...inviteButtonBase,
                    background: TEAM_ACCENT,
                    boxShadow: `0 2px 8px ${tint(TEAM_ACCENT, 0.25)}`,
                  }}
                >
                  <Send size={16} aria-hidden /> Invite team member
                </button>
              )}
              {table === 'volunteers' && (
                <button
                  type="button"
                  onClick={() => setIsInviteOpen(true)}
                  style={{
                    ...inviteButtonBase,
                    background: TEAM_ACCENT,
                    boxShadow: `0 2px 8px ${tint(TEAM_ACCENT, 0.25)}`,
                  }}
                >
                  <UserPlus size={16} aria-hidden /> Invite volunteer
                </button>
              )}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <label
            style={{
              flex: '1 1 220px',
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              background: colors.overlay3,
              borderRadius: radius.lg,
              padding: '0.65rem 1rem',
              border: borders.subtle,
            }}
          >
            <Search size={16} color={colors.textSecondary} aria-hidden />
            <span className="sr-only">Search directory</span>
            <input
              placeholder={
                table === 'staff'
                  ? 'Search staff by name, title, or department…'
                  : 'Search volunteers by name…'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                flex: 1,
                background: 'none',
                border: 'none',
                outline: 'none',
                fontSize: '0.85rem',
                color: colors.textPrimary,
              }}
            />
          </label>
        </div>
      </div>
    </Card>
  );
};

export default DirectoryToolbar;
