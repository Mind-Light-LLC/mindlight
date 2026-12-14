import type { ConnectorSpec } from './catalog';
import { MONEY_CONNECTORS } from './rows/money';
import { DONOR_CONNECTORS } from './rows/donors';
import { FUNDRAISING_CONNECTORS } from './rows/fundraising';
import { DELIVERY_CONNECTORS } from './rows/delivery';
import { WORKPLACE_CONNECTORS } from './rows/workplace';
import { TOOL_CONNECTORS } from './rows/tools';

/**
 * The connector rows, assembled from one file per domain.
 *
 * Split out of `catalog.ts` on 2026-08-04 when that file crossed the 300
 * effective-line target, then split again on 2026-08-14 when the catalog grew
 * from 21 rows to the full stack a nonprofit actually runs. The seam is the
 * same both times: `catalog.ts` owns the SHAPES (what a connector is, what
 * statuses exist) and the QUERIES; these files own the DATA.
 *
 * Adding a connector touches exactly one `rows/` file. Changing what a
 * connector MEANS touches only `catalog.ts`.
 *
 * `catalog.ts`'s header is the contract every row has to satisfy, and the field
 * that matters most is `connect`. Read it before adding a row: `sync` is a
 * promise `useConnectLauncher` has to be able to keep, and setting it on a key
 * the launcher does not handle ships a button that fails every time.
 */
export const CONNECTORS: readonly ConnectorSpec[] = [
  ...MONEY_CONNECTORS,
  ...DONOR_CONNECTORS,
  ...FUNDRAISING_CONNECTORS,
  ...DELIVERY_CONNECTORS,
  ...WORKPLACE_CONNECTORS,
  ...TOOL_CONNECTORS,
];
