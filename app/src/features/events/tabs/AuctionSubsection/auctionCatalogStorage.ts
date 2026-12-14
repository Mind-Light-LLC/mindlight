import type { AuctionItem } from './types';

export function auctionItemFromRecord(record: Record<string, unknown>): AuctionItem {
  return {
    id: String(record.id),
    title: String(record.title ?? ''),
    value: String(record.fair_market_value ?? 0),
    startingBid: String(record.starting_bid ?? 0),
    currentBid: String(record.current_bid ?? 0),
    bids: Number(record.bid_count ?? 0),
    donor: String(record.donor_name ?? ''),
    status: String(record.status ?? 'Draft'),
    image: String(record.image_url ?? ''),
    eventId: record.event_id ? String(record.event_id) : 'unlinked',
    purchaser: record.purchaser ? String(record.purchaser) : undefined,
  };
}

export function auctionItemToRecord(item: AuctionItem, nonprofitId: string) {
  return {
    nonprofit_id: nonprofitId,
    event_id: item.eventId === 'unlinked' || item.eventId === 'all' ? null : item.eventId,
    title: item.title.trim(),
    fair_market_value: Number(item.value) || 0,
    starting_bid: Number(item.startingBid) || 0,
    current_bid: Number(item.currentBid ?? item.startingBid) || 0,
    bid_count: item.bids ?? 0,
    donor_name: item.donor.trim(),
    status: item.status,
    image_url: item.image,
    purchaser: item.purchaser ?? null,
  };
}

export function summarizeAuctionPipeline(items: AuctionItem[]) {
  const draft = items.filter((i) => i.status === 'Draft').length;
  const active = items.filter((i) => i.status === 'Active').length;
  const sold = items.filter((i) => i.status === 'Sold').length;
  const totalFmv = items.reduce((sum, i) => sum + Number(i.value || 0), 0);
  return { draft, active, sold, totalFmv, total: items.length };
}
