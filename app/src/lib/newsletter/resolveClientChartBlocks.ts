import api from '@api/client';

/**
 * Fills whitelisted `data_source.query_key` chart blocks with live series (client + RLS).
 * Mirrors `supabase/functions/_shared/contentAi/resolveChartBlocks.ts` for the browser.
 */
export async function resolveClientChartBlocks(
  nonprofitId: string | undefined,
  blocks: any[],
): Promise<any[]> {
  if (!nonprofitId || !Array.isArray(blocks)) return blocks;
  const out: any[] = [];
  for (const b of blocks) {
    const key = b?.data_source?.query_key;
    if (key === 'donations.monthly_sum_last_12') {
      if (b.type === 'bar_chart' || b.type === 'line_chart') {
        const { data, error } = await api.rpc('content_ai_donations_by_month', {
          p_nonprofit_id: nonprofitId,
          p_months: 12,
        });
        if (!error && Array.isArray(data)) {
          const series = (data as { label: string; value: number }[]).map((r) => ({
            label: r.label,
            value: Number(r.value) || 0,
          }));
          out.push({ ...b, series });
          continue;
        }
      }
      if (b.type === 'donut_chart') {
        const { data, error } = await api.rpc('content_ai_donations_by_month', {
          p_nonprofit_id: nonprofitId,
          p_months: 6,
        });
        if (!error && Array.isArray(data)) {
          const segments = (data as { label: string; value: number }[]).map((r) => ({
            label: r.label,
            value: Number(r.value) || 0,
          }));
          out.push({ ...b, segments });
          continue;
        }
      }
    }
    out.push(b);
  }
  return out;
}
