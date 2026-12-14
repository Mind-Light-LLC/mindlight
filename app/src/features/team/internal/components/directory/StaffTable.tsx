import React, { useEffect, useMemo, useState } from 'react';
import { Shield } from 'lucide-react';
import { Card } from '@components/ui/Card';
import { accentGlass } from '@styles/accentGlass';
import { borders, colors } from '@styles/tokens';
import { DataListHeader, DataListPager, useDataList } from '@components/ui/dataList';
import EmployeeCardModal from './EmployeeCardModal';
import { StaffRow } from './StaffRow';
import {
  STAFF_PAGE_SIZE,
  TEAM_ACCENT,
  staffColumns,
  staffGridColumns,
  type StaffMember,
} from './staffColumns';

export interface StaffTableProps {
  filteredStaff: Array<Record<string, unknown>>;
  isOwner: boolean;
  canManageWorkspaceAccess: boolean;
  searchQuery: string;
  onRefresh: () => void;
  /**
   * Invite a roster member who is not in the workspace yet. Optional so the
   * table still renders read-only where the caller has no invite flow.
   */
  onInvite?: (member: Record<string, unknown>) => void;
}

/**
 * The staff roster on the one list. It paged by hand and could not sort at
 * all; the model pages it at ten and sorts Name, Role, Department, Joined and
 * Status from the header strip, which renders on the row grid so the two
 * line up. Rows are `StaffRow`, exactly as they were.
 */
const StaffTable = ({
  filteredStaff,
  isOwner,
  canManageWorkspaceAccess,
  searchQuery,
  onRefresh,
  onInvite,
}: StaffTableProps) => {
  const [selectedMember, setSelectedMember] = useState<StaffMember | null>(null);
  const columns = useMemo(() => staffColumns(isOwner), [isOwner]);
  const rows = useMemo(() => filteredStaff as StaffMember[], [filteredStaff]);
  const list = useDataList({ rows, columns, pageSize: STAFF_PAGE_SIZE });
  const { setPage } = list;
  // A changed search can shrink the list under the current page; snap back to the first.
  useEffect(() => {
    setPage(0);
  }, [searchQuery, setPage]);

  return (
    <>
      <Card padding="none" style={{ ...accentGlass(TEAM_ACCENT, 'surface'), overflow: 'hidden' }}>
        <DataListHeader
          columns={columns}
          sort={list.sort}
          onToggleSort={list.onToggleSort}
          accent={TEAM_ACCENT}
          style={{
            display: 'grid',
            gridTemplateColumns: staffGridColumns(isOwner),
            gap: '0.5rem',
            padding: '0.75rem 1.25rem',
            background: colors.overlay3,
            borderBottom: borders.subtle,
          }}
        />

        {filteredStaff.length === 0 ? (
          <div
            style={{
              padding: '3rem',
              textAlign: 'center',
              color: colors.textSecondary,
              fontSize: '0.88rem',
            }}
          >
            {searchQuery
              ? 'No staff match your search.'
              : 'No staff members yet. Invite your team to get started.'}
          </div>
        ) : (
          list.rows.map((member) => (
            <StaffRow
              key={member.id}
              member={member}
              isOwner={isOwner}
              canManageWorkspaceAccess={canManageWorkspaceAccess}
              onSelect={() => setSelectedMember(member)}
              onInvite={() => onInvite?.(member)}
            />
          ))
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
            noun="people"
          />
        )}

        <div
          style={{
            padding: '0.65rem 1.25rem',
            background: colors.overlay3,
            borderTop: borders.subtle,
            fontSize: '0.72rem',
            color: colors.textSecondary,
            fontWeight: 600,
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <span>
            {filteredStaff.length} staff member{filteredStaff.length !== 1 ? 's' : ''}
          </span>
          {isOwner && (
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Shield size={12} color={colors.goldDark} aria-hidden /> Admin column visible to
              owners only
            </span>
          )}
          {canManageWorkspaceAccess && (
            <span>
              Workspace: Full = all sidebar areas (for leaders or default). Custom = restricted
              sections.
            </span>
          )}
        </div>
      </Card>

      <EmployeeCardModal
        isOpen={!!selectedMember}
        onClose={() => setSelectedMember(null)}
        member={selectedMember}
        isOwner={isOwner}
        canManageWorkspaceAccess={canManageWorkspaceAccess}
        onRefresh={onRefresh}
      />
    </>
  );
};

export default StaffTable;
