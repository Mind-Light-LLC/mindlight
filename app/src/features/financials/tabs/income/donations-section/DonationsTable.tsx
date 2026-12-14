import React, { useEffect, useMemo } from 'react';
import { Search } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { SurfaceState } from '@components/ui/SurfaceState';
import {
  DataListHeader,
  DataListPager,
  useDataList,
  type DataListColumn,
} from '@components/ui/dataList';
import DonationRow, { getSourceMeta, type DonationRowDonation } from '../DonationRow';
import LedgerViewBar from '../../../components/LedgerViewBar';
import { useLedgerView } from '../../../hooks/useLedgerView';
import { MONEY_IN_VIEWS, applyView } from '../../../utils/ledgerViewModel';

import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../theme/financialGlassTheme';
import styles from '../moneyIn.module.css';

/**
 * The feed used to stop at a hard `.slice(0, 50)` with a "Showing 50 of N"
 * line under it; the 51st donation was unreachable. Fifty is now the page,
 * and the pager walks the rest.
 */
const PAGE_SIZE = 50;

type DonationSortKey = 'donor' | 'source' | 'date' | 'type' | 'amount';

/** The same fallback chain DonationRow reads its source badge from. */
const sourceOf = (d: DonationRowDonation): string =>
  getSourceMeta(
    d.source ||
      (d.salesforce_opportunity_id ? 'salesforce' : '') ||
      (d.stripe_payment_intent_id ? 'stripe' : '') ||
      'mindlight',
  ).label;

const COLUMNS: DataListColumn<DonationRowDonation, DonationSortKey>[] = [
  { key: 'donor', label: 'Donor', sortValue: (d) => d.donor_name || d.donor_email || null },
  { key: 'source', label: 'Source', sortValue: sourceOf },
  {
    key: 'date',
    label: 'Date',
    sortValue: (d) => (d.created_at ? new Date(d.created_at) : null),
    defaultDir: 'desc',
  },
  { key: 'type', label: 'Type', sortValue: (d) => (d.is_recurring ? 'Recurring' : 'One-time') },
  {
    key: 'amount',
    label: 'Amount',
    align: 'right',
    sortValue: (d) => Number(d.amount) || 0,
    defaultDir: 'desc',
  },
];

/** Mirrors DonationRow's grid (2fr 1.5fr 1fr 1fr 1fr, 1rem gap) so the header sits over the cells. */
const COLUMN_WIDTHS: Record<DonationSortKey, string> = {
  donor: '2 1 0%',
  source: '1.5 1 0%',
  date: '1 1 0%',
  type: '1 1 0%',
  amount: '1 1 0%',
};

export interface DonationsTableProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  filterType: string;
  setFilterType: (type: string) => void;
  /** Already narrowed by the section's search and type filter. */
  filteredDonations: DonationRowDonation[];
  programLabelMap: Record<string, string>;
  selectedGiftId?: string | null;
  onSelectGift?: (donation: DonationRowDonation) => void;
  onOpenMappings?: (donation: DonationRowDonation) => void;
}

export const DonationsTable = ({
  searchQuery,
  setSearchQuery,
  filterType,
  setFilterType,
  filteredDonations,
  programLabelMap,
  selectedGiftId = null,
  onSelectGift,
  onOpenMappings,
}: DonationsTableProps) => {
  // Saved views sit BETWEEN the section's search/type filter and the list, so a
  // view narrows what the section already narrowed. The view is in the URL; the
  // section's own controls are not, which is why the pager restarts below on
  // either changing.
  // Bind the generic to the ROW type. Left to inference it picks up
  // `MoneyInRowLike` from the views and the rows lose every column the table
  // actually renders.
  const ledger = useLedgerView<DonationRowDonation>(MONEY_IN_VIEWS, filteredDonations);
  const viewCounts = useMemo(
    () =>
      Object.fromEntries(
        MONEY_IN_VIEWS.map((v) => [v.id, applyView(filteredDonations, v).length]),
      ) as Record<string, number>,
    [filteredDonations],
  );

  const list = useDataList({
    rows: ledger.visible,
    columns: COLUMNS,
    pageSize: PAGE_SIZE,
    initialSort: { by: 'date', dir: 'desc' },
  });
  const { setPage } = list;
  // The search and type filter live in the section; a change there restarts the pager.
  useEffect(() => {
    setPage(0);
  }, [searchQuery, filterType, setPage]);

  return (
    <>
      {/* The card, its title and its figures belong to DonationsSection since
          2026-09-14 (T377); this is the controls row and the rows. The views
          take the room, search and the type filter sit at the end. */}
      <div className={styles.controls}>
        <div className={styles.controlsViews}>
          <LedgerViewBar
            views={MONEY_IN_VIEWS}
            activeId={ledger.view.id}
            onSelect={(id) => {
              ledger.setViewId(id);
              setPage(0);
            }}
            counts={viewCounts}
            unknownViewId={ledger.unknownViewId}
            label="Money In views"
          />
        </div>
        <label className={styles.search}>
          <Search size={14} aria-hidden style={{ color: 'var(--ml-color-text-muted, #888)' }} />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search donors..."
            aria-label="Search donors"
          />
        </label>
        <CustomSelect
          variant="inline"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
        >
          <option value="all">All Types</option>
          <option value="one_time">One-Time</option>
          <option value="recurring">Recurring</option>
          <option value="pending">Pending</option>
        </CustomSelect>
      </div>

      {ledger.visible.length > 0 ? (
        <div className={styles.list}>
          <DataListHeader
            columns={COLUMNS}
            sort={list.sort}
            onToggleSort={list.onToggleSort}
            accent={FINANCIAL_TAB_ACCENT}
            widths={COLUMN_WIDTHS}
            style={{
              gap: '1rem',
              padding: '0.75rem 1.25rem',
              background: FINANCIAL_NEUTRAL_SURFACE.background,
            }}
          />
          {list.rows.map((d, i) => (
            <DonationRow
              key={d.id || i}
              donation={d}
              programLabel={d.program_id ? programLabelMap[d.program_id] : undefined}
              isSelected={Boolean(selectedGiftId && d.id === selectedGiftId)}
              onSelectGift={onSelectGift}
              onOpenMappings={onOpenMappings}
            />
          ))}
          {list.totalPages > 1 && (
            <DataListPager
              page={list.page}
              totalPages={list.totalPages}
              rangeStart={list.rangeStart}
              rangeEnd={list.rangeEnd}
              total={list.total}
              onPrev={list.onPrev}
              onNext={list.onNext}
              accent={FINANCIAL_TAB_ACCENT}
              noun="donations"
              style={{ background: FINANCIAL_NEUTRAL_SURFACE.background }}
            />
          )}
        </div>
      ) : (
        <SurfaceState
          state="empty"
          title="No donations yet"
          description="Donations from Stripe, Salesforce, CSV imports, and the Mind Light portal will appear here."
          accent={FINANCIAL_TAB_ACCENT}
        />
      )}
    </>
  );
};
