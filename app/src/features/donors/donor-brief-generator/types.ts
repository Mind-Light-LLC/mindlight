// ─── DONOR AGGREGATE SHAPE ────────────────────────────────────────────
export interface DonorBriefAggregate {
  id: string;
  name: string;
  email: string;
  totalGiven: number;
  giftCount: number;
  firstGift: string;
  lastGift: string;
  campaigns: Set<string>;
  sources: Set<string>;
  donations: unknown[];
}
