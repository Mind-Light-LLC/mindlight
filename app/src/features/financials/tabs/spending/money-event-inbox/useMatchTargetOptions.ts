import { useEffect, useState } from 'react';
import { financialsApi, programsApi } from '@api';
import type { ProgramOption } from './MoneyEventRow';
import type { ExpenseRequestOption, InvoiceOption, OverheadOption } from './MatchTargetPanel';
import { distinctPayrollPeriods, type PayrollPeriodOption } from './matchModel';

interface RawProgram {
  id?: string;
  name?: string;
  program_name?: string;
}

function normalizePrograms(data: unknown): ProgramOption[] {
  const record = (data ?? {}) as { programs?: RawProgram[] };
  const list: RawProgram[] = Array.isArray(data)
    ? (data as RawProgram[])
    : Array.isArray(record.programs)
      ? record.programs
      : [];
  return list
    .map((p) => ({ id: String(p.id ?? ''), name: String(p.name ?? p.program_name ?? '') }))
    .filter((p) => p.id.length > 0 && p.name.length > 0);
}

function centsLabel(cents: number | null | undefined): string {
  const n = Number(cents ?? 0) / 100;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(
    Number.isFinite(n) ? n : 0,
  );
}

/**
 * Everything a money event row can be attributed to or matched against:
 * programs, open vendor invoices, active overhead, payroll periods and
 * approved expense requests, loaded once per org. Lifted out of
 * `MoneyEventInbox` in D1.4c so the inbox stays under the modularity target
 * once it carries the shared list header and pager. The two setters are
 * exposed because a successful match retires its invoice or request from the
 * options without a refetch.
 */
type Listed = { data?: unknown; error?: { message?: string } | null };

function listFailed(results: readonly Listed[]): string | null {
  const failed = results.find((result) => result.error);
  if (!failed?.error) return null;
  return failed.error.message || 'The lists used to code a bank line could not be loaded.';
}

export function useMatchTargetOptions(nonprofitId: string | undefined | null) {
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [overhead, setOverhead] = useState<OverheadOption[]>([]);
  const [payrollPeriods, setPayrollPeriods] = useState<PayrollPeriodOption[]>([]);
  const [expenseRequests, setExpenseRequests] = useState<ExpenseRequestOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setError(null);
      return undefined;
    }
    (async () => {
      try {
        const [progRes, invRes, recRes, payRes, reqRes] = await Promise.all([
          programsApi.list(nonprofitId),
          financialsApi.listInvoices(nonprofitId),
          financialsApi.listRecurringExpenses(nonprofitId),
          financialsApi.listPayrollAllocations(nonprofitId),
          financialsApi.listExpenseRequests(nonprofitId),
        ]);
        if (cancelled) return;
        const failed = listFailed([progRes, invRes, recRes, payRes, reqRes]);
        if (failed) {
          setError(failed);
          setPrograms([]);
          setInvoices([]);
          setOverhead([]);
          setPayrollPeriods([]);
          setExpenseRequests([]);
          return;
        }
        setError(null);
        setPrograms(normalizePrograms(progRes.data));
        const invRows = Array.isArray(invRes.data) ? invRes.data : [];
        setInvoices(
          invRows
            .filter((r: { status?: string }) => {
              const s = String(r.status ?? '').toLowerCase();
              return s !== 'paid' && s !== 'void' && s !== 'cancelled';
            })
            .map(
              (r: {
                id?: string;
                invoice_number?: string;
                description?: string;
                amount?: number;
              }) => ({
                id: String(r.id ?? ''),
                label: `${r.invoice_number || 'Invoice'} · ${centsLabel(r.amount)}${
                  r.description ? ` · ${r.description}` : ''
                }`,
              }),
            )
            .filter((r: InvoiceOption) => r.id),
        );
        const recRows = Array.isArray(recRes.data) ? recRes.data : [];
        setOverhead(
          recRows
            .filter((r: { status?: string }) => String(r.status ?? 'active') === 'active')
            .map((r: { id?: string; name?: string; category?: string; amount?: number }) => ({
              id: String(r.id ?? ''),
              label: `${r.name || 'Overhead'} · ${r.category || 'overhead'} · ${centsLabel(r.amount)}`,
            }))
            .filter((r: OverheadOption) => r.id),
        );
        const payRows = Array.isArray(payRes.data) ? payRes.data : [];
        setPayrollPeriods(distinctPayrollPeriods(payRows));
        const reqRows = Array.isArray(reqRes.data) ? reqRes.data : [];
        setExpenseRequests(
          reqRows
            .filter((r: { status?: string }) => String(r.status ?? '') === 'approved')
            .map((r: { id?: string; description?: string; amount?: number }) => ({
              id: String(r.id ?? ''),
              label: `${r.description || 'Expense request'} · ${centsLabel(r.amount)}`,
            }))
            .filter((r: ExpenseRequestOption) => r.id),
        );
      } catch {
        if (!cancelled) {
          setError('The lists used to code a bank line could not be loaded.');
          setPrograms([]);
          setInvoices([]);
          setOverhead([]);
          setPayrollPeriods([]);
          setExpenseRequests([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, reloadKey]);

  return {
    programs,
    invoices,
    overhead,
    payrollPeriods,
    expenseRequests,
    error,
    retry: () => setReloadKey((key) => key + 1),
    setInvoices,
    setExpenseRequests,
  };
}
