import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { NewsletterBlock } from './renderEmailBlocksHtml.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Fills `data_source` chart blocks with `series` / `values` from whitelisted queries.
 */
export async function resolveChartBlocksForNonprofit(
  admin: SupabaseClient,
  nonprofitId: string,
  blocks: NewsletterBlock[],
): Promise<NewsletterBlock[]> {
  const out: NewsletterBlock[] = [];
  for (const b of blocks) {
    const ds = (b as { data_source?: { query_key?: string } }).data_source;
    const key = ds?.query_key;
    if (!key) {
      out.push(b);
      continue;
    }
    if (key === 'donations.monthly_sum_last_12') {
      const months = b.type === 'donut_chart' ? 6 : 12;
      const { data: rows, error } = await admin.rpc('content_ai_donations_by_month', {
        p_nonprofit_id: nonprofitId,
        p_months: months,
      });
      if (error || !Array.isArray(rows)) {
        out.push(b);
        continue;
      }
      const series = (rows as { label: string; value: number }[]).map((r) => ({
        label: r.label,
        value: Number(r.value) || 0,
      }));
      if (b.type === 'line_chart' || b.type === 'bar_chart') {
        out.push({ ...b, series });
        continue;
      }
      if (b.type === 'donut_chart') {
        out.push({
          ...b,
          segments: series.map((s) => ({ label: s.label, value: s.value })),
        });
        continue;
      }
      out.push(b);
      continue;
    }
    out.push(b);
  }
  return out;
}

/**
 * @deprecated for edge — months computed in SQL. Kept for reference.
 */
export function _placeholderMonthLabels(_n: number) {
  return MONTHS;
}
