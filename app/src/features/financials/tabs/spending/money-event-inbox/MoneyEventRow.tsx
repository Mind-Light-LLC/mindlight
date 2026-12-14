import React, { useState } from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import type { FinancialTransaction } from '@/types/financials';
import { classifyAttributionNeeds } from '../../../utils/operatingFinanceModel';
import { editPermissionFor } from '../../../utils/expenseEditModel';
import { FUND_TYPE_OPTIONS, type FundTypeOption } from './helpers';
import type { OrgMoneyRow } from '@/lib/jurisdiction/formatOrgMoney';
import MatchTargetPanel, {
  type ExpenseRequestOption,
  type InvoiceOption,
  type OverheadOption,
} from './MatchTargetPanel';
import MoneyEventRowSummary from './MoneyEventRowSummary';
import MoneyEventRowActions from './MoneyEventRowActions';
import TxnObjectPanel from './TxnObjectPanel';
import { matchSummaryLabel, type MatchTarget, type PayrollPeriodOption } from './matchModel';
import { INBOX_ROW_GRID } from './inboxColumns';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';
export type ProgramOption = { id: string; name: string };

export type MoneyEventRowProps = {
  txn: FinancialTransaction;
  programs: ProgramOption[];
  invoices: InvoiceOption[];
  overhead: OverheadOption[];
  payrollPeriods: PayrollPeriodOption[];
  expenseRequests: ExpenseRequestOption[];
  saving: boolean;
  listsFailed?: boolean;
  onSave: (input: {
    transactionId: string;
    program_id: string;
    program_area: string | null;
    category: string;
    fund_type: FundTypeOption;
    overrideReason?: string;
  }) => Promise<void>;
  onMatch: (transactionId: string, target: MatchTarget) => Promise<void>;
  /** Absent means the surface does not offer removal at all. */
  onDelete?: (transactionId: string) => Promise<void>;
  org?: OrgMoneyRow;
  /**
   * Owning org. Required for the Phil handoff, which binds this row to a turn.
   * Absent means the row simply does not offer it, rather than offering a control
   * that would open Phil with nothing bound.
   */
  nonprofitId?: string | null;
};

const MoneyEventRow = ({
  txn,
  programs,
  invoices,
  overhead,
  payrollPeriods,
  expenseRequests,
  saving,
  listsFailed = false,
  onSave,
  onMatch,
  onDelete,
  org,
  nonprofitId,
}: MoneyEventRowProps) => {
  const needs = classifyAttributionNeeds(txn);
  const permission = editPermissionFor({ id: txn.id, source: txn.source });
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [matching, setMatching] = useState(false);
  const [programId, setProgramId] = useState(txn.program_id ? String(txn.program_id) : '');
  const [category, setCategory] = useState(txn.category ? String(txn.category) : '');
  const [fundType, setFundType] = useState<FundTypeOption>(
    (txn.fund_type as FundTypeOption) || 'unrestricted',
  );
  const [overrideReason, setOverrideReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const matchLabel = matchSummaryLabel(txn);

  const canSave = Boolean(txn.id && programId && category.trim() && !saving);
  // Phil can only be asked about a row we can actually name to the Edge.
  const canAskPhil = Boolean(txn.id && nonprofitId);

  const handleSave = async () => {
    if (!txn.id || !canSave) return;
    setError(null);
    const program = programs.find((p) => p.id === programId);
    try {
      await onSave({
        transactionId: txn.id,
        program_id: programId,
        program_area: program?.name ?? null,
        category: category.trim(),
        fund_type: fundType,
        overrideReason: overrideReason.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save attribution');
    }
  };

  const [showDetail, setShowDetail] = useState(false);
  const programName = React.useCallback(
    (id: string) => programs.find((p) => p.id === id)?.name ?? null,
    [programs],
  );

  return (
    <div
      style={{
        borderBottom: '1px solid rgba(0,0,0,0.05)',
        background: FINANCIAL_NEUTRAL_SURFACE.background,
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: INBOX_ROW_GRID,
          gap: '0.75rem',
          alignItems: 'center',
          padding: '0.9rem 1rem',
        }}
      >
        <MoneyEventRowSummary txn={txn} org={org} needs={needs} matchLabel={matchLabel} />
        <CustomSelect
          value={programId}
          onChange={(e) => setProgramId(e.target.value)}
          options={[
            { value: '', label: listsFailed ? 'Could not load programs' : 'Program…' },
            ...programs.map((p) => ({ value: p.id, label: p.name })),
          ]}
          aria-label="Program"
        />
        <input
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Category (rent, food…)"
          aria-label="Category"
          style={{
            width: '100%',
            padding: '0.45rem 0.6rem',
            borderRadius: 8,
            border: '1px solid rgba(0,0,0,0.1)',
            fontSize: '0.8rem',
          }}
        />
        <CustomSelect
          value={fundType}
          onChange={(e) => setFundType(e.target.value as FundTypeOption)}
          options={FUND_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          aria-label="Fund type"
        />
        <MoneyEventRowActions
          txn={txn}
          nonprofitId={nonprofitId}
          saving={saving}
          canAskPhil={canAskPhil}
          canMatch={Boolean(txn.id && !matchLabel)}
          matching={matching}
          onToggleMatch={() => setMatching((v) => !v)}
          canSave={canSave}
          saveLabel={saving ? 'Saving…' : needs.needsAttention ? 'Save' : 'Update'}
          onSave={() => void handleSave()}
          canDelete={Boolean(permission.canDelete && onDelete && txn.id)}
          confirmingDelete={confirmingDelete}
          onConfirmDelete={() => setConfirmingDelete(true)}
          onDelete={() => void onDelete?.(String(txn.id))}
        />
        {matching && txn.id ? (
          <MatchTargetPanel
            invoices={invoices}
            overhead={overhead}
            payrollPeriods={payrollPeriods}
            expenseRequests={expenseRequests}
            saving={saving}
            listsFailed={listsFailed}
            onCancel={() => setMatching(false)}
            onMatch={async (target) => {
              await onMatch(String(txn.id), target);
              setMatching(false);
            }}
          />
        ) : null}
        {permission.readOnlyReason ? (
          <div
            style={{
              gridColumn: '1 / -1',
              fontSize: '0.7rem',
              color: 'var(--ml-color-text-muted, #888)',
              lineHeight: 1.5,
            }}
          >
            {permission.readOnlyReason}
          </div>
        ) : null}
        {error || txn.grant_id ? (
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {txn.grant_id ? (
              <input
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="Override reason if program is outside the grant link"
                aria-label="Restricted override reason"
                style={{
                  width: '100%',
                  padding: '0.4rem 0.6rem',
                  borderRadius: 8,
                  border: '1px solid rgba(0,0,0,0.1)',
                  fontSize: '0.75rem',
                }}
              />
            ) : null}
            {error ? (
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--ml-color-danger, #b91c1c)',
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div style={{ padding: '0 1rem 0.7rem' }}>
        <button
          type="button"
          onClick={() => setShowDetail((v) => !v)}
          aria-expanded={showDetail}
          style={{
            border: 'none',
            background: 'transparent',
            padding: 0,
            cursor: 'pointer',
            fontSize: '0.72rem',
            fontWeight: 600,
            color: 'var(--ml-color-text-muted, #55635d)',
          }}
        >
          {showDetail ? 'Hide details' : 'Where this came from'}
        </button>
        {showDetail ? <TxnObjectPanel txn={txn} programName={programName} /> : null}
      </div>
    </div>
  );
};

export default MoneyEventRow;
