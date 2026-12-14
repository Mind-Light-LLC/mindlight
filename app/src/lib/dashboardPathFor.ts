/**
 * Builds the canonical dashboard URL path (`/dashboard/:id`) for a nonprofit.
 *
 * When a loaded nonprofit record carries a `public_id` (uuid alias), that uuid
 * is emitted first; otherwise the legacy text `id` (or a bare string id) is
 * used. Foreign keys and every `nonprofit_id` column stay text; this helper
 * changes URLs only.
 */
export type NonprofitAddressable =
  | string
  | {
      id?: string | null;
      nonprofitId?: string | null;
      public_id?: string | null;
      publicId?: string | null;
    }
  | null
  | undefined;

function cleanSegment(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

const confirmedNonprofitIds = new Set<string>();

/**
 * Records a resolved `nonprofits.id` primary key in memory so `/dashboard/:id`
 * knows a UUID-shaped primary key has already been resolved or selected and does
 * not re-enter `DashboardRedirect`. Never register `nonprofits.public_id` aliases here.
 */
export function markConfirmedNonprofitId(nonprofitId: string | null | undefined): void {
  const seg = cleanSegment(nonprofitId);
  if (seg) {
    confirmedNonprofitIds.add(seg);
  }
}

export function isConfirmedNonprofitId(nonprofitId: string | null | undefined): boolean {
  const seg = cleanSegment(nonprofitId);
  return seg ? confirmedNonprofitIds.has(seg) : false;
}

export function resetConfirmedNonprofitIdsForTests(): void {
  confirmedNonprofitIds.clear();
}

export function dashboardPathFor(nonprofit: NonprofitAddressable): string {
  if (typeof nonprofit === 'string') {
    const seg = cleanSegment(nonprofit);
    return seg ? `/dashboard/${seg}` : '/dashboard';
  }
  if (!nonprofit || typeof nonprofit !== 'object') {
    return '/dashboard';
  }
  const seg =
    cleanSegment(nonprofit.public_id) ||
    cleanSegment(nonprofit.publicId) ||
    cleanSegment(nonprofit.id) ||
    cleanSegment(nonprofit.nonprofitId);
  return seg ? `/dashboard/${seg}` : '/dashboard';
}
