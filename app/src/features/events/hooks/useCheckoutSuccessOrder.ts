import { useEffect, useState } from 'react';
import { eventsApi } from '@api';
import type { EventTicketOrder } from '@/types/ticketing';

/**
 * Resolves the ticket order a buyer just returned from Stripe with.
 *
 * Extracted from `EventView` because that component crossed the 300-line
 * `max-lines-per-function` cap by ten lines, which reddened the repo-wide lint
 * ratchet at `release:land` even though every cell had been green on its own.
 * The discipline is to restructure rather than suppress, and this effect was the
 * cleanest seam: it owns one piece of state, reads only the query string and the
 * user id, and nothing else in the view touches `setPurchaseOrder`.
 *
 * The `mounted` latch is carried over verbatim and is load-bearing. The return
 * leg from checkout is exactly when a user is most likely to navigate away
 * mid-request, and setting state after that unmount is the warning this pattern
 * exists to avoid.
 *
 * Returns null until both query params are present AND the lookup resolves, so
 * a caller can render the confirmation panel on truthiness alone.
 */
export function useCheckoutSuccessOrder(
  query: URLSearchParams,
  userId: string | undefined,
): EventTicketOrder | null {
  const [purchaseOrder, setPurchaseOrder] = useState<EventTicketOrder | null>(null);

  useEffect(() => {
    let mounted = true;

    const resolveSuccessfulCheckout = async () => {
      const sessionId = query.get('session_id');
      const purchased = query.get('tickets') === 'purchased';
      if (!purchased || !sessionId || !userId) return;

      const { data } = await eventsApi.getBuyerTicketOrderBySession(sessionId, userId);
      if (!mounted) return;
      setPurchaseOrder(data || null);
    };

    resolveSuccessfulCheckout();

    return () => {
      mounted = false;
    };
  }, [query, userId]);

  return purchaseOrder;
}
