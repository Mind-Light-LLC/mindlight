import React, { useEffect, useMemo, useState } from 'react';
import { ListChecks } from 'lucide-react';
import { DataListHeader, DataListPager, useDataList } from '@components/ui/dataList';
import LedgerViewBar from '../../../components/LedgerViewBar';
import { useLedgerView } from '../../../hooks/useLedgerView';
import { SPENDING_VIEWS, applyView, type LedgerView } from '../../../utils/ledgerViewModel';
import type { FinancialTransaction } from '@/types/financials';
import {
  OPERATING_FINANCE_COPY,
  selectNeedsAttentionTransactions,
} from '../../../utils/operatingFinanceModel';
import MoneyEventRow from './MoneyEventRow';
import { INBOX_COLUMNS, INBOX_HEADER_GRID, INBOX_PAGE_SIZE } from './inboxColumns';
import { SurfaceState } from '@components/ui/SurfaceState';
import { useMatchTargetOptions } from './useMatchTargetOptions';
import { useMoneyEventActions } from './useMoneyEventActions';
import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';
import FinanceCard from '../../../components/FinanceCard';
import cardStyles from '../../../components/financeCard.module.css';
import { useNonprofit } from '@hooks/useNonprofits';
export type MoneyEventInboxProps = {
  nonprofitId: string | undefined | null;
  transactions: FinancialTransaction[];
  onUpdated?: () => void;
};

/** The finance green the row controls already read in. */
const INBOX_ACCENT = '#059669';

const MoneyEventInbox = ({ nonprofitId, transactions, onUpdated }: MoneyEventInboxProps) => {
  const { data: org } = useNonprofit(nonprofitId);
  const {
    programs,
    invoices,
    overhead,
    payrollPeriods,
    expenseRequests,
    error: listsError,
    retry: retryLists,
    setInvoices,
    setExpenseRequests,
  } = useMatchTargetOptions(nonprofitId);
  const [localTxns, setLocalTxns] = useState(transactions);

  useEffect(() => {
    setLocalTxns(transactions);
  }, [transactions]);

  // The selector's own default limit of 40 was a second silent cap under the
  // inbox count; now that the list pages, every row that needs attention is
  // counted and reachable (D1.4c).
  const needsAttention = useMemo(
    () => selectNeedsAttentionTransactions(localTxns, Number.POSITIVE_INFINITY),
    [localTxns],
  );

  const allExpenses = useMemo(
    () => localTxns.filter((t) => (t.transaction_type ?? 'expense') === 'expense'),
    [localTxns],
  );
  // The old boolean toggle (Inbox / All spending) is now the first two saved
  // views, so the same control is addressable: `?view=all` is a link. The
  // default view wraps the EXISTING needs-attention selector by id rather than
  // re-deriving it, because that selector encodes rules a row predicate here
  // would quietly get wrong.
  const views = useMemo<LedgerView<(typeof allExpenses)[number]>[]>(() => {
    const attentionIds = new Set(needsAttention.map((t) => t.id));
    return [
      {
        id: 'needs-attention',
        label: 'Inbox',
        describe: 'Expenses that still need a person: uncoded, unmatched, or unreceipted.',
        match: (row) => attentionIds.has(row.id),
      },
      ...SPENDING_VIEWS,
    ];
  }, [needsAttention]);

  const ledger = useLedgerView(views, allExpenses);

  const viewCounts = useMemo(
    () =>
      Object.fromEntries(views.map((v) => [v.id, applyView(allExpenses, v).length])) as Record<
        string,
        number
      >,
    [views, allExpenses],
  );

  const list = useDataList({
    rows: ledger.visible,
    columns: INBOX_COLUMNS,
    pageSize: INBOX_PAGE_SIZE,
    initialSort: { by: 'date', dir: 'desc' },
  });

  const { savingId, handleDelete, handleMatch, handleSave } = useMoneyEventActions({
    nonprofitId,
    localTxns,
    setLocalTxns,
    setInvoices,
    setExpenseRequests,
    onUpdated,
  });

  const open = needsAttention.length;

  return (
    <FinanceCard
      icon={ListChecks}
      title={OPERATING_FINANCE_COPY.inboxTitle}
      trailing={open > 0 ? <span className={cardStyles.countPill}>{open} to code</span> : undefined}
      data-testid="money-event-inbox"
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          gap: '0.5rem',
          marginBottom: '0.4rem',
        }}
      >
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            letterSpacing: '0.07em',
            textTransform: 'uppercase',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          Charges · newest first
        </span>
        <span style={{ fontSize: '0.75rem', color: 'var(--ml-color-text-muted)' }}>
          Vendors and attribution live on the row
        </span>
      </div>
      <p
        style={{
          fontSize: '0.8rem',
          color: 'var(--ml-color-text-muted, #888)',
          margin: '0 0 0.9rem',
        }}
      >
        {OPERATING_FINANCE_COPY.inboxUtility}
      </p>

      <div style={{ marginBottom: '0.9rem' }}>
        <LedgerViewBar
          views={views}
          activeId={ledger.view.id}
          onSelect={(id) => {
            ledger.setViewId(id);
            // A narrower view can have fewer pages than the one being left, so
            // the pager must go home or it points past the end.
            list.setPage(0);
          }}
          counts={viewCounts}
          unknownViewId={ledger.unknownViewId}
          label="Spending views"
        />
      </div>

      {listsError ? (
        <SurfaceState
          state="error"
          title="Coding lists could not load"
          message={listsError}
          retry={retryLists}
        />
      ) : null}

      {list.total === 0 ? (
        <p style={{ fontSize: '0.85rem', color: 'var(--ml-color-text-muted, #666)', margin: 0 }}>
          {ledger.view.id === 'needs-attention'
            ? OPERATING_FINANCE_COPY.inboxEmpty
            : `Nothing here. ${ledger.view.describe}`}
        </p>
      ) : (
        <div
          style={{
            border: '1px solid var(--ml-color-border-subtle, rgba(15, 23, 42, 0.06))',
            borderRadius: 14,
            overflow: 'hidden',
          }}
        >
          <DataListHeader
            columns={INBOX_COLUMNS}
            sort={list.sort}
            onToggleSort={list.onToggleSort}
            accent={INBOX_ACCENT}
            style={{
              display: 'grid',
              gridTemplateColumns: INBOX_HEADER_GRID,
              gap: '0.75rem',
              padding: '0.6rem 1rem',
              background: FINANCIAL_NEUTRAL_SURFACE.background,
            }}
          />
          {list.rows.map((txn) => (
            <MoneyEventRow
              key={txn.id || `${txn.transaction_date}-${txn.amount}`}
              txn={txn}
              programs={programs}
              invoices={invoices}
              overhead={overhead}
              payrollPeriods={payrollPeriods}
              expenseRequests={expenseRequests}
              listsFailed={Boolean(listsError)}
              saving={savingId === txn.id}
              nonprofitId={nonprofitId ?? null}
              onSave={handleSave}
              onMatch={handleMatch}
              onDelete={handleDelete}
              org={org}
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
              accent={INBOX_ACCENT}
              noun="expenses"
            />
          )}
        </div>
      )}
    </FinanceCard>
  );
};

export default MoneyEventInbox;
