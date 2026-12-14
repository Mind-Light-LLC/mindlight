import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Plus, Wallet } from 'lucide-react';
import { financialsApi } from '@api/domains/financials';
import { SurfaceState } from '@components/ui/SurfaceState';
import { FINANCIAL_TAB_ACCENT } from '../../../theme/financialGlassTheme';
import { PeriodCard } from './PeriodCard';
import { PeriodEditorModal, type ProgramOption } from './PeriodEditorModal';
import {
  buildSplitInserts,
  draftFromGroup,
  groupPayrollPeriods,
  type PeriodDraft,
  type PayrollAllocationRow,
  type PayrollPeriodGroup,
} from './payrollPeriodModel';

type Props = {
  nonprofitId?: string | null;
};

const PayrollSection = ({ nonprofitId }: Props) => {
  const queryClient = useContext(QueryClientContext);
  const [rows, setRows] = useState<PayrollAllocationRow[]>([]);
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<PeriodDraft | null>(null);

  const fetchData = useCallback(async () => {
    if (!nonprofitId) {
      setRows([]);
      setPrograms([]);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    const [allocRes, progRes] = await Promise.all([
      financialsApi.listPayrollAllocations(nonprofitId),
      financialsApi.listPayrollPrograms(nonprofitId),
    ]);
    const failed = allocRes.error || progRes.error;
    if (failed) {
      setRows([]);
      setPrograms([]);
      setLoadError(allocRes.error?.message || 'Payroll periods could not be loaded.');
      setLoading(false);
      return;
    }
    setRows(Array.isArray(allocRes.data) ? (allocRes.data as PayrollAllocationRow[]) : []);
    setPrograms(
      (Array.isArray(progRes.data) ? (progRes.data as Array<{ id?: string; name?: string }>) : [])
        .map((p) => ({ id: String(p.id ?? ''), name: String(p.name ?? '').trim() }))
        .filter((p) => p.id && p.name),
    );
    setLoading(false);
  }, [nonprofitId]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const groups = useMemo(() => groupPayrollPeriods(rows), [rows]);
  const programNames = useMemo(
    () => Object.fromEntries(programs.map((p) => [p.id, p.name])),
    [programs],
  );

  const openCreate = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const openEdit = (group: PayrollPeriodGroup) => {
    setEditing(draftFromGroup(group));
    setEditorOpen(true);
  };

  const handleSave = async (draft: PeriodDraft, inserts: ReturnType<typeof buildSplitInserts>) => {
    if (!nonprofitId) throw new Error('Missing organization');
    const emp = draft.employee_ref.trim() || null;
    const { error } = await financialsApi.replacePayrollPeriodSplits(
      nonprofitId,
      draft.period_start,
      draft.period_end,
      inserts,
      emp,
    );
    if (error) throw new Error(error.message || 'Save failed');
    await fetchData();
    if (queryClient) {
      void queryClient.invalidateQueries({
        queryKey: ['financials', 'card-grid', 'payrollAllocations'],
      });
    }
  };

  if (!nonprofitId) return null;

  if (loadError) {
    return (
      <SurfaceState
        state="error"
        title="Payroll could not load"
        message={loadError}
        retry={() => void fetchData()}
      />
    );
  }

  if (loading) {
    return (
      <div
        role="status"
        style={{
          textAlign: 'center',
          padding: '2rem',
          color: 'var(--ml-color-text-muted)',
          fontSize: '0.85rem',
        }}
      >
        Loading payroll...
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        style={{
          textAlign: 'center',
          padding: '2rem',
          borderRadius: 16,
          background: 'var(--ml-color-surface-muted)',
          color: 'var(--ml-color-danger)',
          fontSize: '0.85rem',
        }}
      >
        <p style={{ margin: '0 0 0.75rem', fontWeight: 600 }}>{loadError}</p>
        <button
          type="button"
          onClick={() => void fetchData()}
          style={{
            padding: '0.45rem 1rem',
            borderRadius: 999,
            border: '1px solid var(--ml-color-border-subtle)',
            background: 'transparent',
            color: 'var(--ml-color-text-primary)',
            fontSize: '0.8rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              background: 'rgba(34,197,94,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Wallet size={22} color={FINANCIAL_TAB_ACCENT} />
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
              Staff payroll and allocations
            </h3>
            <p
              style={{
                fontSize: '0.8rem',
                color: 'var(--ml-color-text-muted)',
                margin: '0.15rem 0 0',
              }}
            >
              Recorded staff pay and program splits across functions.
            </p>
          </div>
        </div>
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={openCreate}
          style={{
            padding: '0.6rem 1.15rem',
            borderRadius: 12,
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
          <Plus size={16} /> Add staff or period
        </motion.button>
      </div>

      {groups.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {groups.map((group) => (
            <PeriodCard
              key={group.key}
              group={group}
              programNames={programNames}
              onEdit={openEdit}
            />
          ))}
        </div>
      ) : (
        <div
          style={{
            textAlign: 'center',
            padding: '2.5rem 1.5rem',
            background: 'var(--ml-color-surface-muted, rgba(0,0,0,0.03))',
            borderRadius: 20,
            border: '2px dashed var(--ml-color-border-subtle, rgba(0,0,0,0.1))',
          }}
        >
          <Wallet
            size={32}
            color={FINANCIAL_TAB_ACCENT}
            style={{ opacity: 0.45, marginBottom: 12 }}
          />
          <h4 style={{ margin: '0 0 0.4rem', fontSize: '1rem', fontWeight: 800 }}>
            Allocate payroll by staff or period
          </h4>
          <p
            style={{
              margin: '0 auto 1.25rem',
              maxWidth: 420,
              fontSize: '0.85rem',
              color: 'var(--ml-color-text-muted)',
            }}
          >
            Add a pay period and split gross pay across program, management, and fundraising so
            Overview and Tax can see where labor went.
          </p>
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={openCreate}
            style={{
              padding: '0.65rem 1.4rem',
              borderRadius: 12,
              border: 'none',
              background: FINANCIAL_TAB_ACCENT,
              color: 'var(--text-inverse)',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Plus size={16} /> Add your first period
          </motion.button>
        </div>
      )}

      <PeriodEditorModal
        isOpen={editorOpen}
        initial={editing}
        programs={programs}
        onClose={() => setEditorOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
};

export default PayrollSection;
