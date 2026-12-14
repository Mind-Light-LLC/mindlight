import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { UserPlus } from 'lucide-react';
import { accentGlass } from '@styles/accentGlass';
import { borders, colors, radius } from '@styles/tokens';
import { DataListHeader, DataListPager, useDataList } from '@components/ui/dataList';
import {
  VOLUNTEER_COLUMNS,
  VOLUNTEER_COLUMN_WIDTHS,
  VOLUNTEER_PAGE_SIZE,
  type VolunteerRow,
} from './volunteerColumns';

/** Indigo workspace accent shared across the Team glass surfaces (spec). */
const TEAM_ACCENT = 'var(--team-accent, #6366f1)';

/** Tint a #rrggbb token to an rgba string (keeps tags token-derived). */
const tint = (color: string, alpha: number): string =>
  `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`;

const formatDate = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
};

export interface VolunteerTableProps {
  filteredVolunteers: VolunteerRow[];
  searchQuery: string;
}

const VolunteerTable = ({ filteredVolunteers, searchQuery }: VolunteerTableProps) => {
  const list = useDataList({
    rows: filteredVolunteers,
    columns: VOLUNTEER_COLUMNS,
    pageSize: VOLUNTEER_PAGE_SIZE,
  });
  const { setPage } = list;
  // A changed search can shrink the list under the current page; snap back to the first.
  useEffect(() => {
    setPage(0);
  }, [searchQuery, setPage]);

  return (
    <div
      style={{
        ...accentGlass(TEAM_ACCENT, 'surface'),
        borderRadius: radius['2xl'],
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: '0.8rem 1.5rem',
          background: colors.overlay3,
          borderBottom: borders.subtle,
          display: 'flex',
          gap: '0.5rem',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            color: colors.textMuted,
            marginRight: '0.5rem',
          }}
        >
          FILTER LOGISTICS:
        </span>
        {['Vegetarian', 'Driver', 'T-Shirt: XL', 'Age: 18-24'].map((tag) => (
          <button
            key={tag}
            style={{
              padding: '0.3rem 0.8rem',
              borderRadius: radius['3xl'],
              border: borders.subtle,
              background: colors.white,
              fontSize: '0.7rem',
              fontWeight: 600,
              color: colors.textLight,
              cursor: 'pointer',
            }}
          >
            {tag}
          </button>
        ))}
      </div>

      <DataListHeader
        columns={VOLUNTEER_COLUMNS}
        sort={list.sort}
        onToggleSort={list.onToggleSort}
        accent={TEAM_ACCENT}
        widths={VOLUNTEER_COLUMN_WIDTHS}
        style={{
          gap: 0,
          padding: '0.8rem 1.5rem',
          background: colors.overlay3,
          borderBottom: borders.subtle,
        }}
      />

      {filteredVolunteers.length === 0 ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: colors.textMuted }}>
          <UserPlus size={32} color={colors.textPlaceholder} style={{ marginBottom: '0.5rem' }} />
          <div style={{ fontSize: '0.85rem' }}>
            {searchQuery ? 'No volunteers match your search' : 'No volunteers yet.'}
          </div>
          <div style={{ fontSize: '0.75rem', marginTop: '0.3rem' }}>
            Volunteers can be invited by clicking &apos;Invite Volunteer&apos; above.
          </div>
        </div>
      ) : (
        list.rows.map((member, idx) => {
          const tags = [
            { type: 'diet', label: 'Vegetarian' },
            { type: 'skill', label: 'Driver' },
            { type: 'apparel', label: 'Size: M' },
            { type: 'demo', label: '25-34' },
          ];

          return (
            <motion.div
              key={member.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: idx * 0.05 }}
              style={{
                display: 'grid',
                gridTemplateColumns: '2fr 1fr 1fr 2.5fr 1fr',
                padding: '1rem 1.5rem',
                borderBottom: borders.subtle,
                alignItems: 'center',
              }}
              whileHover={{ backgroundColor: tint(TEAM_ACCENT, 0.04) }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: radius.full,
                    background: tint(TEAM_ACCENT, 0.1),
                    border: `2px solid ${tint(TEAM_ACCENT, 0.25)}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  {member.profiles?.avatar_url ? (
                    <img
                      src={member.profiles.avatar_url}
                      alt=""
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: TEAM_ACCENT }}>
                      {(member.profiles?.full_name || '?')[0].toUpperCase()}
                    </span>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: colors.textPrimary }}>
                    {member.profiles?.full_name || 'Unknown'}
                  </div>
                  <div
                    style={{
                      fontSize: '0.65rem',
                      color: colors.textTertiary,
                      display: 'flex',
                      flexDirection: 'column',
                      marginTop: '0.2rem',
                    }}
                  >
                    {member.profiles?.email && <span>{member.profiles.email}</span>}
                    {member.phone && <span>{member.phone}</span>}
                    {!member.profiles?.email && !member.phone && <span>No contact info</span>}
                  </div>
                  {member.allowed_tabs && member.allowed_tabs.length > 0 && (
                    <span
                      style={{
                        fontSize: '0.6rem',
                        color: TEAM_ACCENT,
                        marginTop: '0.2rem',
                        display: 'block',
                      }}
                    >
                      Tabs:{' '}
                      {member.allowed_tabs
                        .map((t) => t.charAt(0).toUpperCase() + t.slice(1))
                        .join(', ')}
                    </span>
                  )}
                </div>
              </div>

              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: colors.goldDark }}>
                {member.total_hours || 0} hrs
              </div>

              <div>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    color:
                      member.status === 'active'
                        ? colors.successDark
                        : member.status === 'requested'
                          ? TEAM_ACCENT
                          : colors.warningDark,
                  }}
                >
                  {/* Status semantics: green = active, indigo = requested, amber = pending. */}
                  <div
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: radius.full,
                      background:
                        member.status === 'active'
                          ? colors.successBright
                          : member.status === 'requested'
                            ? TEAM_ACCENT
                            : colors.warning,
                    }}
                  />
                  {member.status.charAt(0).toUpperCase() + member.status.slice(1)}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {tags.map((tag, i) => (
                  <span
                    key={i}
                    style={{
                      padding: '0.2rem 0.5rem',
                      borderRadius: radius.xs,
                      background: tint(TEAM_ACCENT, 0.1),
                      color: TEAM_ACCENT,
                      fontSize: '0.6rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    {tag.label}
                  </span>
                ))}
              </div>

              <div style={{ fontSize: '0.8rem', color: colors.textSecondary }}>
                {formatDate(member.joined_at)}
              </div>
            </motion.div>
          );
        })
      )}

      {list.totalPages > 1 && (
        <DataListPager
          page={list.page}
          totalPages={list.totalPages}
          rangeStart={list.rangeStart}
          rangeEnd={list.rangeEnd}
          total={list.total}
          onPrev={list.onPrev}
          onNext={list.onNext}
          accent={TEAM_ACCENT}
          noun="volunteers"
        />
      )}

      <div
        style={{
          padding: '0.6rem 1.5rem',
          background: colors.overlay3,
          borderTop: borders.subtle,
          fontSize: '0.7rem',
          color: colors.textMuted,
          fontWeight: 600,
        }}
      >
        {filteredVolunteers.length} volunteer{filteredVolunteers.length !== 1 ? 's' : ''} ·{' '}
        {filteredVolunteers.reduce((sum, v) => sum + (v.total_hours || 0), 0)} total hours logged
      </div>
    </div>
  );
};

export default VolunteerTable;
