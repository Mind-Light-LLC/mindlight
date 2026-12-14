import type { ConnectorSpec } from '@config/integrations/catalog';
import { connectorLogo } from '@config/integrations/logos';

/**
 * Tab-local glue. The connector catalog itself is NOT here any more.
 *
 * This file used to hold a second, private catalog of 18 connectors filtered
 * down to 11, while `src/config/integrations/` declared itself "the single
 * source of truth" and held 21. Both were real, both were read by shipping code
 * (this tab from here, Phil's tool inventory and onboarding's connect step from
 * there), and they disagreed: Blackbaud was `beta` in one and offered as a plain
 * connectable tile in the other, and a connector renamed in one place kept its
 * old name in the other. Two catalogs is one catalog plus a bug that has not
 * surfaced yet.
 *
 * So the data is gone and only the two things that are genuinely tab-local
 * remain: the deep links, and the adapter onto the older card's prop shape.
 */

/**
 * Where to send someone for a tool we do not broker auth for.
 *
 * Only reachable through `useConnectLauncher`'s final fallthrough, which no
 * catalog row should now hit: every key that reaches `connect()` carries
 * `connect: 'sync'`, and those all match an earlier branch. Kept because the
 * fallthrough itself is worth keeping honest, and a login link is a better last
 * resort than an error dialog.
 */
export const LOGIN_URLS: Record<string, string> = {
  mailchimp: 'https://login.mailchimp.com/',
  slack: 'https://slack.com/signin',
  googledrive: 'https://workspace.google.com/',
  zoom: 'https://zoom.us/signin',
  billcom: 'https://app.bill.com/login',
  expensify: 'https://www.expensify.com/signin',
  asana: 'https://app.asana.com/-/login',
};

/** The prop shape `ExpandedContent` still expects. */
export interface ConnectorDetailItem {
  key: string;
  name: string;
  desc: string;
  fullDesc: string;
  features: string[];
  color: string;
  abbr: string;
  logo: string | null;
}

/**
 * Project a catalog row onto the older card's shape.
 *
 * `features` is empty by design rather than invented. The old catalog carried
 * three marketing bullets per connector ("Ledger sync", "Invoice tracking")
 * which were written for the 11 connectors that had them and would have to be
 * fabricated for the other 88. The expanded card renders `add` instead, which is
 * the one line that actually tells someone what to do next.
 */
export function toDetailItem(spec: ConnectorSpec): ConnectorDetailItem {
  return {
    key: spec.key,
    name: spec.name,
    desc: spec.syncs,
    fullDesc: spec.add,
    features: [],
    color: spec.color,
    abbr: spec.abbr,
    logo: connectorLogo(spec.key),
  };
}
