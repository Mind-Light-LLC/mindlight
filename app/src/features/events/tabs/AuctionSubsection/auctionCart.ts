import type { AuctionItem } from './types';

/** Event-filter value for the org warehouse (unlinked lots). */
export const CATALOG_SCOPE = 'catalog';

const CONTINUE_KINDS = new Set(['gala', 'auction']);

export function isUnlinkedItem(item: Pick<AuctionItem, 'eventId'>): boolean {
  return !item.eventId || item.eventId === 'unlinked' || item.eventId === 'all';
}

export function catalogInventory(items: AuctionItem[]): AuctionItem[] {
  return items.filter((item) => isUnlinkedItem(item) && item.status !== 'Sold');
}

export function cartItems(items: AuctionItem[], eventId: string): AuctionItem[] {
  if (!eventId || eventId === CATALOG_SCOPE || eventId === 'all') return [];
  return items.filter((item) => item.eventId === eventId);
}

export function addableCatalogItems(items: AuctionItem[]): AuctionItem[] {
  return catalogInventory(items);
}

export function declarableCartItems(items: AuctionItem[], eventId: string): AuctionItem[] {
  return cartItems(items, eventId).filter((item) => item.status === 'Draft');
}

export function displayedAuctionItems(
  items: AuctionItem[],
  selectedEventId: string,
): AuctionItem[] {
  if (!selectedEventId || selectedEventId === CATALOG_SCOPE || selectedEventId === 'all') {
    return catalogInventory(items);
  }
  return cartItems(items, selectedEventId);
}

export function auctionStatusLabel(status: string): string {
  return status === 'Active' ? 'Listed' : status;
}

export function isAuctionContinueKind(kind: string | null | undefined): boolean {
  if (!kind) return false;
  return CONTINUE_KINDS.has(kind.trim().toLowerCase());
}

export function nextSurfaceAfterCreate(
  kind: string | null | undefined,
  eventId: string | null | undefined,
): { subsection: 'auction'; eventId: string } | null {
  if (!eventId || !isAuctionContinueKind(kind)) return null;
  return { subsection: 'auction', eventId };
}

export function matchesAuctionSearch(item: AuctionItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return item.title.toLowerCase().includes(needle) || item.donor.toLowerCase().includes(needle);
}

/** Patch to send when returning a lot to the warehouse. Null means refuse. */
export function returnToCatalogPatch(
  item: Pick<AuctionItem, 'status'>,
): { eventId: 'unlinked'; status: 'Draft' } | null {
  if (item.status === 'Sold') return null;
  return { eventId: 'unlinked', status: 'Draft' };
}
