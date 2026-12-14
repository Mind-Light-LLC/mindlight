import { useEffect, useState } from 'react';
import { api } from '@api';
import { computeProgramCostSnapshot, type ProgramCostTx } from '@lib/programCostSnapshot';
import { getCampaignLinkedProgramId } from '../utils/getCampaignLinkedProgramId';
import {
  deriveProgramHealth,
  type ProgramFinancials,
  type ProgramHealth,
} from '../utils/programFinancialHealth';
import type { CampaignRecord, ProgramRecord } from './types';

export type ProgramFinancialsEntry = ProgramFinancials & { health: ProgramHealth };
export type ProgramFinancialsMap = Record<string, ProgramFinancialsEntry>;

/** Minimal PostgREST filter shape — avoids `any` while calling `api.query`. */
type FilterQuery = {
  select: (cols: string) => FilterQuery;
  eq: (col: string, value: unknown) => FilterQuery;
};

const norm = (s: string | null | undefined): string => (s ?? '').trim().toLowerCase();
const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Read-only per-program financial signals for the Portfolio (P1). Surfaces data
 * that already exists — spend (programCostSnapshot bucket-match), grant coverage
 * (v_grant_allocation_coverage), campaign funding (moneyIn) — and degrades
 * gracefully: if finance/grants are not connected the reads fail closed and the
 * card falls back to budget + campaign funding rather than inventing numbers.
 */
export function useProgramFinancials(
  nonprofitId: string | undefined,
  programs: ProgramRecord[],
  campaigns: CampaignRecord[],
): { financials: ProgramFinancialsMap; loading: boolean } {
  const [financials, setFinancials] = useState<ProgramFinancialsMap>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId || programs.length === 0) {
      // Keep the previous state object when already empty: callers may pass a
      // fresh `[]` every render (flag-off path), and a new `{}` here would
      // re-render forever (setState -> render -> new deps -> setState).
      setFinancials((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      setLoading(false);
      return () => {};
    }

    const run = async () => {
      setLoading(true);

      // moneyIn: funding raised via linked campaigns (no extra fetch).
      const moneyInByProgram = new Map<string, number>();
      for (const c of campaigns) {
        const pid = getCampaignLinkedProgramId(c as unknown as Record<string, unknown>);
        if (!pid) continue;
        moneyInByProgram.set(pid, (moneyInByProgram.get(pid) ?? 0) + num(c.raised));
      }

      // spend: program-tagged expense buckets (fails closed if finance not connected).
      const spendByArea = new Map<string, number>();
      try {
        const res = await api.query('financial_transactions', (q) =>
          (q as FilterQuery)
            .select('amount, transaction_date, transaction_type, category, program_area')
            .eq('nonprofit_id', nonprofitId),
        );
        const txns = ((res?.data ?? []) as ProgramCostTx[]) || [];
        const snap = computeProgramCostSnapshot(txns, 90);
        for (const b of snap?.byProgramBucket ?? []) spendByArea.set(norm(b.label), b.totalUsd);
      } catch {
        /* finance not connected / RLS — spend stays unknown */
      }

      // grant coverage: secured allocation dollars per program (fails closed).
      const allocatedByProgram = new Map<string, number>();
      try {
        const res = await api.query('v_grant_allocation_coverage', (q) =>
          (q as FilterQuery).select('program_id, allocated_amount').eq('nonprofit_id', nonprofitId),
        );
        const rows = (res?.data ?? []) as { program_id?: string; allocated_amount?: number }[];
        for (const row of rows) {
          if (!row.program_id) continue;
          allocatedByProgram.set(
            row.program_id,
            (allocatedByProgram.get(row.program_id) ?? 0) + num(row.allocated_amount),
          );
        }
      } catch {
        /* no grants / RLS — coverage stays unknown */
      }

      const map: ProgramFinancialsMap = {};
      for (const p of programs) {
        const budget = typeof p.budget === 'number' ? p.budget : null;
        const spendMatch = spendByArea.get(norm(p.name));
        const spend = typeof spendMatch === 'number' ? spendMatch : null;
        const moneyIn = moneyInByProgram.has(p.id) ? (moneyInByProgram.get(p.id) as number) : null;
        const allocated = allocatedByProgram.get(p.id);
        const coverage =
          typeof allocated === 'number' && spend && spend > 0
            ? Math.min(100, Math.round((allocated / spend) * 100))
            : null;
        const entry: ProgramFinancials = { moneyIn, spend, budget, coverage };
        map[p.id] = { ...entry, health: deriveProgramHealth(entry) };
      }

      if (!cancelled) {
        setFinancials(map);
        setLoading(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, programs, campaigns]);

  return { financials, loading };
}
