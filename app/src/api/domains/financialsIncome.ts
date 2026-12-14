import api from '@api/client';
import { netAssetReleasesApi } from './netAssetReleases';

/**
 * The slice of the query builder these reads use. Declared structurally rather
 * than typed `any` (the older idiom in `financials.ts`) so a typo in a column
 * or a filter is a compile error here.
 */
type InventoryQuery = {
  select: (columns: string) => InventoryQuery;
  eq: (column: string, value: unknown) => InventoryQuery;
  is: (column: string, value: null) => InventoryQuery;
  order: (column: string, options: { ascending: boolean }) => InventoryQuery;
};

/**
 * Money In: the reads the channel board needs, and the one writer that can
 * record a gift by hand.
 *
 * Split out of `financials.ts` rather than added to it. The manual-entry path
 * carries a long reason (the browser is structurally unable to insert a
 * donation) that would sit oddly in the middle of donations CRUD, and
 * `financials.ts` is already at the file-size cap.
 *
 * Spread into `financialsApi`, so every caller keeps reaching these through
 * the one finance barrel.
 */
export const financialsIncomeApi = {
  /**
   * Contributed inventory on hand (donated food, supplies, equipment held at a
   * date). A balance-sheet asset rather than a gift, which is why it is read
   * separately from donations and never summed into them.
   */
  listContributedInventory: (nonprofitId: string) =>
    api.query('contributed_inventory', (q: InventoryQuery) =>
      q
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('as_of_date', { ascending: false }),
    ),

  /**
   * Record one gift by hand: a DAF grant, a stock transfer, an in-kind
   * donation, a mailed check.
   *
   * This goes through `finance-orchestrator` and NOT through a table write,
   * and that is not a style choice. Introspected live 2026-08-25: `donations`
   * grants no INSERT to `authenticated` or `anon` and carries no INSERT policy
   * at all, so the browser cannot create a gift under any circumstances. The
   * orchestrator holds the service role behind `assertFinancePipelineAccess`,
   * which requires either the service-role bearer or an authenticated member
   * of this workspace.
   *
   * `create_connector: false` matters: the default would mint an integration
   * connector row named `manual_entry` and show a phantom connection in
   * Settings. Nothing was connected; someone typed a gift in.
   *
   * `payload.transaction.external_id` is the idempotency key. The caller mints
   * it once per form so a double submit updates one row instead of writing two.
   */
  recordIncome: (nonprofitId: string, payload: { donor: unknown; transaction: unknown }) =>
    api.invoke('finance-orchestrator', {
      provider: 'manual-entry',
      nonprofit_id: nonprofitId,
      payload_type: 'donation',
      create_connector: false,
      payloads: [payload],
    }),

  ...netAssetReleasesApi,
};
