import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Search, ShieldCheck } from 'lucide-react';
import { type StakeholderCardDefinition } from '@api';
import type { CardPopupFilter } from '../grid/cardCapture';
import {
  deriveCardRecordRows,
  resolveCardEmptyPosture,
  type StakeholderRecordRow,
  type StakeholderRecordStatus,
} from './stakeholderRecordRows';
import { useCardAppendedRows } from './cardActions/cardActionTypes';
import type { StakeholderCardResolvedData } from './useStakeholderRoomData';
import gridStyles from './stakeholderGrid.module.css';
import inspStyles from './stakeholderInspector.module.css';

export { deriveCardRecordRows, type StakeholderRecordRow, type StakeholderRecordStatus };

const styles = { ...gridStyles, ...inspStyles };

export interface StakeholderRecordsTableProps {
  readonly card: StakeholderCardDefinition;
  readonly data: StakeholderCardResolvedData | null;
  readonly orgName: string;
  readonly initialFilter?: CardPopupFilter;
  readonly onInspectRowProvenance?: (row: StakeholderRecordRow) => void;
}

export function StakeholderRecordsTable({
  card,
  data,
  orgName,
  initialFilter,
  onInspectRowProvenance,
}: StakeholderRecordsTableProps): React.ReactElement {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | StakeholderRecordStatus>('All');
  const [periodFilter, setPeriodFilter] = useState<string | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const appendedRows = useCardAppendedRows();
  const allRows = useMemo(
    () => [...appendedRows, ...deriveCardRecordRows(card, data, orgName)],
    [appendedRows, card, data, orgName],
  );

  useEffect(() => {
    setStatusFilter('All');
    setQuery('');
    setPeriodFilter(null);
    setSelectedRowId(null);

    if (!initialFilter) return;
    const matchedItem = initialFilter.item
      ? allRows.find(
          (r) => r.id === initialFilter.item || r.filterTokens?.includes(initialFilter.item!),
        )
      : undefined;
    const matchedCategory =
      !initialFilter.item && initialFilter.category
        ? allRows.find(
            (r) =>
              r.id === initialFilter.category ||
              r.category === initialFilter.category ||
              r.filterTokens?.includes(initialFilter.category!),
          )
        : undefined;
    const matchedRow = matchedItem ?? matchedCategory;
    if (matchedRow) setSelectedRowId(matchedRow.id);

    if (initialFilter.period) {
      const periodNeedle = initialFilter.period;
      const periodDay = periodNeedle.slice(0, 10);
      const matchesExactPeriod = allRows.some(
        (r) => r.period === periodNeedle || r.filterTokens?.includes(periodNeedle),
      );
      const matchesDayPeriod =
        !matchesExactPeriod &&
        periodDay !== periodNeedle &&
        allRows.some((r) => r.period === periodDay || r.filterTokens?.includes(periodDay));
      if (matchesExactPeriod) setPeriodFilter(periodNeedle);
      else if (matchesDayPeriod) setPeriodFilter(periodDay);
      else if (!matchedRow) setQuery(periodNeedle);
    }

    if (!matchedRow) {
      if (initialFilter.item) setQuery(initialFilter.item);
      else if (initialFilter.category) setQuery(initialFilter.category);
    }
  }, [allRows, card.key, initialFilter]);

  const statusOptions = useMemo<ReadonlyArray<'All' | StakeholderRecordStatus>>(() => {
    const unique = Array.from(new Set(allRows.map((row) => row.status)));
    return ['All', ...unique];
  }, [allRows]);

  const filteredRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return allRows.filter((row) => {
      if (statusFilter !== 'All' && row.status !== statusFilter) return false;
      if (
        periodFilter &&
        row.period !== periodFilter &&
        !row.filterTokens?.includes(periodFilter)
      ) {
        return false;
      }
      if (!needle) return true;
      return (
        row.title.toLowerCase().includes(needle) ||
        row.category.toLowerCase().includes(needle) ||
        row.amountDisplay.toLowerCase().includes(needle) ||
        row.sourceLabel.toLowerCase().includes(needle) ||
        Boolean(row.period?.toLowerCase().includes(needle)) ||
        row.detailFields.some((f) => f.value.toLowerCase().includes(needle))
      );
    });
  }, [allRows, periodFilter, query, statusFilter]);

  const selectedRow = useMemo(
    () => filteredRows.find((row) => row.id === selectedRowId) ?? null,
    [filteredRows, selectedRowId],
  );

  if (allRows.length === 0) {
    return (
      <section
        className={styles.recordsEmptyState}
        aria-label="Records table"
        data-testid="inspector-records-pane"
      >
        <span className={styles.honestEmptyLabel} data-testid="records-empty-status">
          {resolveCardEmptyPosture(card)}
        </span>
        <h4 className={styles.emptyHeading}>{card.emptyState.heading}</h4>
        <p className={styles.emptySentence}>{card.emptyState.sentence}</p>
      </section>
    );
  }

  return (
    <section
      className={styles.pdfSheet}
      aria-label="Records table"
      data-testid="inspector-records-pane"
    >
      <div className={styles.recordsToolbar}>
        <label className={styles.recordsSearchWrap}>
          <Search size={13} aria-hidden="true" />
          <input
            type="search"
            className={styles.recordsSearchInput}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${card.title.toLowerCase()} records...`}
            aria-label="Search records"
            data-testid="records-search-input"
          />
        </label>
        <div className={styles.recordsFilterRow} role="group" aria-label="Filter records by status">
          {periodFilter ? (
            <button
              type="button"
              className={styles.recordsFilterBtn}
              aria-pressed="true"
              data-testid="records-period-chip"
              onClick={() => setPeriodFilter(null)}
            >
              {`Period: ${periodFilter} x`}
            </button>
          ) : null}
          {statusOptions.map((option) => (
            <button
              key={option}
              type="button"
              className={styles.recordsFilterBtn}
              aria-pressed={statusFilter === option}
              data-testid={`records-filter-${option.toLowerCase().replace(/\s+/g, '-')}`}
              onClick={() => setStatusFilter(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {filteredRows.length === 0 ? (
        <div className={styles.recordsNoMatches} data-testid="records-no-matches">
          <p className={styles.emptySentence}>No matching records for the current search.</p>
          <button
            type="button"
            className={styles.secondaryActionBtn}
            onClick={() => {
              setQuery('');
              setStatusFilter('All');
              setPeriodFilter(null);
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className={styles.recordsTableWrap}>
          <table className={styles.recordsTable}>
            <thead>
              <tr>
                <th scope="col">Record</th>
                <th scope="col">Status</th>
                <th scope="col" className={styles.numericHeader}>
                  Value
                </th>
                <th scope="col">Updated</th>
                <th scope="col">Provenance</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => {
                const isSelected = row.id === selectedRowId;
                return (
                  <tr key={row.id} data-selected={isSelected ? 'true' : undefined}>
                    <td>
                      <div className={styles.recordTitleCell}>{row.title}</div>
                      <div className={styles.recordCategoryCell}>{row.category}</div>
                    </td>
                    <td>
                      <span className={styles.recordStatusPill} data-status={row.status}>
                        {row.status}
                      </span>
                    </td>
                    <td
                      className={styles.numericCell}
                      style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}
                    >
                      {row.amountDisplay}
                    </td>
                    <td
                      className={styles.tabularNums}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {row.updatedAt}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={styles.recordProvenanceBtn}
                        aria-expanded={isSelected}
                        data-testid={`record-provenance-${row.id}`}
                        onClick={() => {
                          setSelectedRowId((prev) => (prev === row.id ? null : row.id));
                          onInspectRowProvenance?.(row);
                        }}
                      >
                        <ShieldCheck size={12} aria-hidden="true" />
                        <span>{row.sourceLabel}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedRow ? (
        <div
          className={styles.recordProvenanceCard}
          role="region"
          aria-label="Selected record provenance"
          data-testid="record-provenance-detail"
        >
          <div className={styles.recordProvenanceHead}>
            <strong>
              <CheckCircle2
                size={13}
                aria-hidden="true"
                style={{ verticalAlign: 'middle', marginRight: 5 }}
              />
              {selectedRow.title}
            </strong>
            <button type="button" className={styles.spanBtn} onClick={() => setSelectedRowId(null)}>
              Close
            </button>
          </div>
          <p className={styles.emptySentence}>{selectedRow.provenanceSummary}</p>
          {selectedRow.detailFields.length > 0 ? (
            <div className={styles.pdfSchedule}>
              {selectedRow.detailFields.map((field) => (
                <div key={field.label} className={styles.pdfScheduleRow}>
                  <span>{field.label}</span>
                  <strong
                    className={styles.tabularNums}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {field.value}
                  </strong>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
