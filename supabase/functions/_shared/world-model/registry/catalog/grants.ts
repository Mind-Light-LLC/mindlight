/**
 * Handler for list_open_grants, moved out of ../catalog.ts unchanged so that file stays an
 * assembler. It reads the unified `nonprofit_grant_applications` table. The capability entry and its
 * routing description remain in ../catalog.ts.
 */

import type { CapabilityHandler } from '../types.ts';
import { clampLimit, fmtDate, toNumber } from '../helpers.ts';

const OPEN_GRANT_STATUSES = [
  'discovered',
  'saved',
  'researching',
  'in_progress',
  'draft',
  'drafting',
  'in_review',
  'reviewing',
  'submitted',
  'pending',
  'reporting',
];

export const listOpenGrantsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 10, 5);

  const { data, error } = await ctx.db
    .from('nonprofit_grant_applications')
    .select(
      'id, funder_name, grant_name, title, status, amount_requested, deadline, focus_area, updated_at',
    )
    .eq('nonprofit_id', ctx.nonprofitId!)
    .in('status', OPEN_GRANT_STATUSES)
    .order('deadline', { ascending: true, nullsFirst: false })
    .limit(limit);

  if (error) {
    return { ok: false, error: error.message || 'Failed to load grants' };
  }

  const rows = Array.isArray(data) ? data : [];
  const grants = rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      name: (r.grant_name || r.title || 'Untitled grant') as string,
      funder: (r.funder_name || 'Unknown funder') as string,
      status: (r.status || 'draft') as string,
      amountRequested: toNumber(r.amount_requested, 0),
      deadline: fmtDate(r.deadline as string | null),
      focusArea: (r.focus_area as string | null) ?? null,
    };
  });

  return {
    ok: true,
    data: { nonprofitId: ctx.nonprofitId, count: grants.length, grants },
    provenance: { source: 'nonprofit_grant_applications', asOf: new Date().toISOString() },
  };
};
