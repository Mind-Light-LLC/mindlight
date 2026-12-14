// The donor aggregate shape (DonorSegmentAggregate) moved to
// `@lib/donorAggregate` as DonorAggregate in D1.8d, with the aggregation.

// ─── SAVED SEGMENT (UI shape) ─────────────────────────────────────────
// The client-facing shape of a persisted segment. `filters` is the criteria
// applied when the segment is clicked; `count` is the donor count captured at
// save time (a real snapshot, mirroring the pre-persistence in-memory behavior).
export interface SavedSegment {
  id: string;
  name: string;
  filters: Record<string, unknown>;
  count: number;
  savedAt: string;
}
