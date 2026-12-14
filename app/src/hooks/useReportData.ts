/**
 * useReportData - fetch all data needed for report generation.
 *
 * Returns donations, transactions, grants, team, and computed stats
 * so that the Report Preview modal can display and customize live data.
 */

import { useState, useEffect, useCallback } from 'react';
import api from '@api/client';
import { listMarketingMaterials } from '@api';

interface DonationRow {
  amount?: number | string | null;
  status?: string | null;
  donor_email?: string | null;
  donor_name?: string | null;
  [key: string]: unknown;
}

interface TransactionRow {
  amount?: number | string | null;
  transaction_type?: string | null;
  [key: string]: unknown;
}

export interface ReportStats {
  totalRevenue: number;
  totalExpenses: number;
  cashOnHand: number;
  burnRate: number;
  donorCount: number;
}

export interface ReportDataBundle {
  donations: DonationRow[];
  transactions: TransactionRow[];
  grants: Record<string, unknown>[];
  team: Record<string, unknown>[];
  stats: ReportStats;
  marketingMaterials: Array<{ title: string }>;
}

function useReportData(nonprofitId: string | null | undefined) {
  const [data, setData] = useState<ReportDataBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const fetchData = useCallback(async () => {
    if (!nonprofitId) return;
    setLoading(true);
    setError(null);

    try {
      const [donationsRes, grantsRes, teamRes, transactionsRes] = await api.batch([
        api.supabase
          .from('donations')
          .select('*')
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: false }),
        api.supabase
          .from('nonprofit_grant_applications')
          .select('*')
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: false }),
        api.supabase
          .from('nonprofit_team')
          .select('*, profiles:profiles_public(full_name, email)')
          .eq('nonprofit_id', nonprofitId),
        api.supabase
          .from('financial_transactions')
          .select('*')
          .eq('nonprofit_id', nonprofitId)
          .order('transaction_date', { ascending: false }),
      ]);

      const donations = (donationsRes?.data || []) as DonationRow[];
      const grants = (grantsRes?.data || []) as Record<string, unknown>[];
      const team = (teamRes?.data || []) as Record<string, unknown>[];
      const transactions = (transactionsRes?.data || []) as TransactionRow[];

      const completedDonations = donations.filter((d) => d.status === 'completed' || !d.status);
      const totalRevenue = completedDonations.reduce((s, d) => s + Number(d.amount || 0), 0);
      const donorCount = new Set(
        completedDonations.map((d) => d.donor_email || d.donor_name || 'anonymous'),
      ).size;

      const totalExpenses = transactions
        .filter((t) => t.transaction_type === 'expense')
        .reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0);

      const stats: ReportStats = {
        totalRevenue,
        totalExpenses,
        cashOnHand: 0,
        burnRate: 0,
        donorCount,
      };

      const marketingRes = await listMarketingMaterials(nonprofitId);
      const marketingMaterials = ((marketingRes?.data || []) as Array<{ title: string }>).map(
        (item) => ({
          title: item.title,
        }),
      );

      setData({ donations, transactions, grants, team, stats, marketingMaterials });
    } catch (err) {
      console.error('useReportData error:', err);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

export default useReportData;
