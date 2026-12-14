import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Building2, Calendar, Plus } from 'lucide-react';
import { financialsApi } from '@api/domains/financials';
import { SurfaceState } from '@components/ui/SurfaceState';
import { FinanceCardDataContext } from '../../grid/financeCardData';
import { FINANCIAL_NEUTRAL_SURFACE, FINANCIAL_TAB_ACCENT } from '../../theme/financialGlassTheme';
import { AddExpenseModal } from './rent-facilities-section/AddExpenseModal';
import { ExpenseCard } from './rent-facilities-section/ExpenseCard';
import { RecurringKpiStrip } from './rent-facilities-section/RecurringKpiStrip';
import {
  candidateBankTransactionsForExpense,
  currentCyclePayment,
  frequencyMonthlyFactor,
  getDaysUntilDue,
  matchedPaymentsForExpense,
  splitExpenseDisplayName,
  type RecurringExpenseInput,
  type RecurringExpenseRecord,
  type RecurringMatchTransaction,
  type VendorOption,
} from './rent-facilities-section/helpers';

export interface RentFacilitiesSectionProps {
  nonprofitId?: string | null;
  transactions?: readonly RecurringMatchTransaction[];
  onTransactionsChanged?: () => void;
}

const RentFacilitiesSection = ({
  nonprofitId,
  transactions,
  onTransactionsChanged,
}: RentFacilitiesSectionProps) => {
  const cardData = useContext(FinanceCardDataContext);
  const queryClient = useContext(QueryClientContext);
  const [expenses, setExpenses] = useState<RecurringExpenseRecord[]>([]);
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<RecurringExpenseRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [matchingId, setMatchingId] = useState<string | null>(null);
  const [localMatchOverrides, setLocalMatchOverrides] = useState<
    Record<string, { expenseId: string; matchedAt: string }>
  >({});

  const invalidateRecurringCaches = useCallback(() => {
    if (!queryClient) return;
    void queryClient.invalidateQueries({
      queryKey: ['financials', 'card-grid', 'recurringExpenses'],
    });
    void queryClient.invalidateQueries({ queryKey: ['financials'] });
  }, [queryClient]);

  const fetchData = useCallback(async () => {
    if (!nonprofitId) {
      setExpenses([]);
      setVendors([]);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    const [expRes, vendorRes] = await Promise.all([
      financialsApi.listRecurringExpenses(nonprofitId),
      financialsApi.listVendors(nonprofitId),
    ]);
    if (expRes.error) {
      setExpenses([]);
      setLoadError(expRes.error.message || 'Recurring expenses could not be loaded.');
    } else if (Array.isArray(expRes.data)) {
      setExpenses(expRes.data as RecurringExpenseRecord[]);
    }
    if (Array.isArray(vendorRes.data)) {
      setVendors(
        (vendorRes.data as Array<{ id?: string; name?: string }>)
          .map((v) => ({ id: String(v.id ?? ''), name: String(v.name ?? '').trim() }))
          .filter((v) => v.id && v.name),
      );
    }
    setLoading(false);
  }, [nonprofitId]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const effectiveTransactions = useMemo<RecurringMatchTransaction[]>(() => {
    const base = (transactions ??
      (cardData?.transactions as readonly RecurringMatchTransaction[] | undefined) ??
      []) as readonly RecurringMatchTransaction[];
    return base.map((txn) => {
      const override = localMatchOverrides[txn.id];
      if (!override) return txn;
      return {
        ...txn,
        match_kind: 'recurring_expense',
        matched_recurring_expense_id: override.expenseId,
        matched_at: override.matchedAt,
      };
    });
  }, [cardData?.transactions, localMatchOverrides, transactions]);

  const handleAdd = async (expenseData: RecurringExpenseInput) => {
    if (!nonprofitId) return;
    const { data, error } = await financialsApi.createRecurringExpense({
      nonprofit_id: nonprofitId,
      ...expenseData,
    });
    if (!error && data) {
      setExpenses((prev) => [data as RecurringExpenseRecord, ...prev]);
      invalidateRecurringCaches();
    }
  };

  const handleUpdate = async (id: string, updates: RecurringExpenseInput) => {
    const { data, error } = await financialsApi.updateRecurringExpense(id, { ...updates });
    if (!error) {
      setExpenses((prev) =>
        prev.map((item) =>
          item.id === id
            ? ({ ...item, ...updates, ...(data as object) } as RecurringExpenseRecord)
            : item,
        ),
      );
      invalidateRecurringCaches();
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await financialsApi.deleteRecurringExpense(id);
    if (!error) {
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      invalidateRecurringCaches();
    }
  };

  const handleMatchPayment = async (expenseId: string, transactionId: string) => {
    setMatchingId(transactionId);
    try {
      const res = await financialsApi.matchTransaction(transactionId, {
        kind: 'recurring_expense',
        recurring_expense_id: expenseId,
      });
      if (!res.error) {
        setLocalMatchOverrides((prev) => ({
          ...prev,
          [transactionId]: { expenseId, matchedAt: new Date().toISOString() },
        }));
        if (queryClient) {
          void queryClient.invalidateQueries({ queryKey: ['financial-transactions'] });
        }
        invalidateRecurringCaches();
        onTransactionsChanged?.();
      }
    } finally {
      setMatchingId(null);
    }
  };

  const sortedExpenses = useMemo(
    () => [...expenses].sort((a, b) => getDaysUntilDue(a.due_day) - getDaysUntilDue(b.due_day)),
    [expenses],
  );

  const totalMonthly = useMemo(
    () =>
      Math.round(
        expenses.reduce(
          (sum, exp) => sum + (Number(exp.amount) || 0) * frequencyMonthlyFactor(exp.frequency),
          0,
        ),
      ),
    [expenses],
  );
  const totalAnnual = totalMonthly * 12;

  const nextDue = useMemo(() => {
    const unpaid = sortedExpenses.filter((exp) => {
      const matched = matchedPaymentsForExpense(exp.id, effectiveTransactions);
      return !currentCyclePayment(exp, matched);
    });
    if (unpaid.length === 0) return null;
    const first = unpaid[0];
    return {
      days: getDaysUntilDue(first.due_day),
      name: splitExpenseDisplayName(first.name).cleanName,
      amount: first.amount,
    };
  }, [effectiveTransactions, sortedExpenses]);

  if (loadError) {
    return (
      <SurfaceState
        state="error"
        title="Recurring expenses could not load"
        message={loadError}
        retry={() => void fetchData()}
      />
    );
  }

  if (loading) {
    return (
      <div
        role="status"
        style={{ textAlign: 'center', padding: '3rem', color: 'var(--ml-color-text-muted)' }}
      >
        <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Loading recurring expenses...</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <RecurringKpiStrip
        totalMonthlyCents={totalMonthly}
        totalAnnualCents={totalAnnual}
        expenseCount={expenses.length}
        nextDue={nextDue}
      />

      <div
        style={{
          background: FINANCIAL_NEUTRAL_SURFACE.background,
          border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
          borderRadius: '24px',
          padding: '1.65rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1.25rem',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                background: 'rgba(34, 197, 94, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Calendar size={22} color={FINANCIAL_TAB_ACCENT} />
            </div>
            <div>
              <h3
                style={{
                  fontSize: '1.1rem',
                  fontWeight: 800,
                  margin: 0,
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                Recurring Expenses
              </h3>
              <p
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--ml-color-text-muted)',
                  margin: '0.15rem 0 0 0',
                }}
              >
                Provider contracts, leases, utilities, insurance, and subscriptions
              </p>
            </div>
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              setEditingExpense(null);
              setModalOpen(true);
            }}
            style={{
              padding: '0.6rem 1.2rem',
              borderRadius: '12px',
              border: 'none',
              background: FINANCIAL_TAB_ACCENT,
              color: 'var(--text-inverse)',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Plus size={16} /> Add Expense
          </motion.button>
        </div>

        {sortedExpenses.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {sortedExpenses.map((exp) => (
              <ExpenseCard
                key={exp.id}
                expense={exp}
                matchedPayments={matchedPaymentsForExpense(exp.id, effectiveTransactions)}
                candidatePayments={candidateBankTransactionsForExpense(exp, effectiveTransactions)}
                matchingId={matchingId}
                onMatchPayment={handleMatchPayment}
                onEdit={(target) => {
                  setEditingExpense(target);
                  setModalOpen(true);
                }}
                onDelete={handleDelete}
              />
            ))}
          </div>
        ) : (
          <div
            style={{
              textAlign: 'center',
              padding: '2.75rem 1.5rem',
              background: FINANCIAL_NEUTRAL_SURFACE.background,
              borderRadius: '20px',
              border: '2px dashed var(--ml-color-border-subtle)',
            }}
          >
            <Building2
              size={36}
              color={FINANCIAL_TAB_ACCENT}
              style={{ opacity: 0.45, marginBottom: '0.85rem' }}
            />
            <h4
              style={{
                fontSize: '1rem',
                fontWeight: 800,
                color: 'var(--ml-color-text-primary)',
                margin: '0 0 0.45rem',
              }}
            >
              Add Recurring Schedules
            </h4>
            <p
              style={{
                fontSize: '0.85rem',
                color: 'var(--ml-color-text-muted)',
                margin: '0 auto 1.35rem',
                maxWidth: 400,
              }}
            >
              Record rent, utilities, insurance, and software contracts with provider quotes and
              match outgoing bank payments in one click.
            </p>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setEditingExpense(null);
                setModalOpen(true);
              }}
              style={{
                padding: '0.65rem 1.4rem',
                borderRadius: '12px',
                border: 'none',
                background: FINANCIAL_TAB_ACCENT,
                color: 'var(--text-inverse)',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
              }}
            >
              <Plus size={16} /> Add Your First Expense
            </motion.button>
          </div>
        )}
      </div>

      <AddExpenseModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        onAdd={handleAdd}
        onUpdate={handleUpdate}
        initialExpense={editingExpense}
        nonprofitId={nonprofitId}
        vendors={vendors}
      />
    </div>
  );
};

export default RentFacilitiesSection;
