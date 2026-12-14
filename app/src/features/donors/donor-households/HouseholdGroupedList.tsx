import React, { useEffect, useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import { GlassCard } from '@components/ui/glass';
import {
  DataListHeader,
  DataListPager,
  useDataList,
  type DataListColumn,
  type SortState,
} from '@components/ui/dataList';
import { DONORS_ACCENT } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { DONOR_PAGE_SIZE, type DonorSortKey } from '../components/crm/crmColumns';
import { DonorEntryRow } from './HouseholdListChrome';
import HouseholdRow from './HouseholdRow';
import type { DirectoryEntry } from './householdModel';

/**
 * The Directory in grouping mode. Same list, same density, same 25-row pager:
 * households collapse into one row, everyone else stays exactly as they were.
 * This replaces CRMTable only while the toggle is on, so the ungrouped
 * directory is untouched by anything in this file.
 *
 * Sorting runs in `householdModel.sortEntries`, because a household orders by
 * its rollup rather than any one member, so the columns here only label and
 * the header reads the directory's shared sort state. Paging is the model's.
 */

const COLUMNS: DataListColumn<DirectoryEntry, DonorSortKey>[] = [
  { key: 'name', label: 'Donor or household', sortable: true },
  { key: 'last', label: 'Last gift', sortable: true },
  { key: 'total', label: 'Recorded giving', align: 'right', sortable: true },
];

export interface HouseholdGroupedListProps {
  entries: DirectoryEntry[];
  sort: SortState<DonorSortKey>;
  onToggleSort: (key: DonorSortKey) => void;
  householdCount: number;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectDonorKey: (donorKey: string) => void;
  onManageHousehold: (householdId: string) => void;
  onNewHousehold: () => void;
}

export function HouseholdGroupedList({
  entries,
  sort,
  onToggleSort,
  householdCount,
  loading,
  error,
  onRetry,
  onSelectDonorKey,
  onManageHousehold,
  onNewHousehold,
}: HouseholdGroupedListProps): JSX.Element {
  const [expanded, setExpanded] = useState<string | null>(null);
  const list = useDataList({ rows: entries, columns: COLUMNS, pageSize: DONOR_PAGE_SIZE });
  const { setPage } = list;

  // The sort lives upstream, so a change there restarts the pager here.
  useEffect(() => {
    setPage(0);
  }, [entries.length, sort.by, sort.dir, setPage]);

  return (
    <GlassCard accent={DONORS_ACCENT} padding="0.6rem" data-testid="household-grouped-list">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          padding: '0.5rem 1rem',
          borderBottom: `1px solid ${T.borderSubtle}`,
        }}
      >
        <DataListHeader
          columns={COLUMNS}
          sort={sort}
          onToggleSort={onToggleSort}
          accent={DONORS_ACCENT}
          style={{ flex: '1 1 auto', padding: 0, borderBottom: 'none' }}
        />
        <button
          type="button"
          onClick={onNewHousehold}
          style={{
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            padding: '0.2rem 0.55rem',
            background: 'transparent',
            border: `1px solid ${T.borderStrong}`,
            borderRadius: radius.pill,
            color: T.accent,
            fontFamily: 'inherit',
            fontSize: '0.7rem',
            fontWeight: typography.bold,
            cursor: 'pointer',
          }}
        >
          <Plus size={11} aria-hidden />
          New household
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            margin: '0.5rem 0.25rem 0',
            padding: '0.55rem 0.75rem',
            borderRadius: radius.md,
            border: `1px solid ${T.borderStrong}`,
            fontSize: '0.78rem',
            fontWeight: typography.semibold,
            color: T.danger,
          }}
        >
          <AlertTriangle size={14} aria-hidden />
          <span style={{ flex: 1 }}>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            style={{
              background: 'none',
              border: `1px solid ${T.borderStrong}`,
              borderRadius: radius.pill,
              color: T.danger,
              fontFamily: 'inherit',
              fontSize: '0.7rem',
              fontWeight: typography.bold,
              padding: '0.15rem 0.55rem',
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.3rem',
          paddingTop: '0.45rem',
        }}
      >
        {list.rows.map((entry) =>
          entry.kind === 'household' ? (
            <HouseholdRow
              key={entry.key}
              rollup={entry.household}
              expanded={expanded === entry.key}
              onToggle={() => setExpanded((cur) => (cur === entry.key ? null : entry.key))}
              onManage={() => onManageHousehold(entry.key)}
              onSelectMember={onSelectDonorKey}
            />
          ) : (
            <DonorEntryRow
              key={entry.key}
              donor={entry.donor}
              onSelect={() => onSelectDonorKey(entry.donor.id)}
            />
          ),
        )}

        {list.rows.length === 0 && (
          <p
            style={{
              margin: 0,
              padding: '2.5rem 1rem',
              textAlign: 'center',
              fontSize: typography.base,
              fontWeight: typography.semibold,
              color: T.muted,
            }}
          >
            {loading ? 'Loading households…' : 'No donors match your filters.'}
          </p>
        )}
      </div>

      {list.totalPages > 1 && (
        <DataListPager
          page={list.page}
          totalPages={list.totalPages}
          rangeStart={list.rangeStart}
          rangeEnd={list.rangeEnd}
          total={list.total}
          onPrev={list.onPrev}
          onNext={list.onNext}
          accent={DONORS_ACCENT}
          noun="rows"
          style={{ marginTop: '0.45rem' }}
        />
      )}

      <div
        style={{
          padding: '0.7rem 1rem 0.35rem',
          borderTop: `1px solid ${T.borderSubtle}`,
          marginTop: list.totalPages > 1 ? 0 : '0.45rem',
          fontSize: typography.sm,
          color: T.muted,
        }}
      >
        {householdCount === 0
          ? 'No households yet. Group two donors so a couple is thanked once, not twice.'
          : `${entries.length} rows · ${householdCount} household${householdCount === 1 ? '' : 's'}`}
      </div>
    </GlassCard>
  );
}

export default HouseholdGroupedList;
