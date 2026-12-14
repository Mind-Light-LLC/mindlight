/**
 * The spec registry: every connector spec in this directory, by slug.
 *
 * ── Why this file lives INSIDE specs/ ────────────────────────────────────────
 *
 * Deno cannot glob a directory at import time, so the registry has to be an
 * explicit list. Putting the list here rather than beside `AdapterFactory`
 * means a connector cell that adds a spec touches only `specs/`: the spec file
 * and one line in this index. That is the footprint `connector:footprint`
 * enforces (K5 in CONNECTOR_PROGRAM.md), and it is what makes connector 14
 * cost one file where connector 13 cost a 300-line adapter.
 *
 * `AdapterFactory` falls back to this registry for any slug it has no hand-
 * written case for; `SpecDrivenAdapter` executes whatever it finds, provided
 * the spec declares `baseUrl` and `auth`.
 */
import type { ConnectorSpec } from '../types.ts';
import { blackbaudSpec } from './blackbaud.ts';
import { bloomerangSpec } from './bloomerang.ts';
import { donorperfectSpec } from './donorperfect.ts';
import { financialedgeSpec } from './financialedge.ts';
import { hubspotSpec } from './hubspot.ts';
import { kindfulSpec } from './kindful.ts';
import { littlegreenlightSpec } from './littlegreenlight.ts';
import { mailchimpSpec } from './mailchimp.ts';
import { mondaySpec } from './monday.ts';
import { neoncrmSpec } from './neoncrm.ts';
import { plaidSpec } from './plaid.ts';
import { quickbooksSpec } from './quickbooks.ts';
import { salesforceSpec } from './salesforce.ts';
import { stripeSpec } from './stripe.ts';

export const SPEC_REGISTRY: Readonly<Record<string, Readonly<ConnectorSpec>>> = Object.freeze({
  [bloomerangSpec.slug]: bloomerangSpec,
  [donorperfectSpec.slug]: donorperfectSpec,
  [salesforceSpec.slug]: salesforceSpec,
  // The six specs below were written by their adapter cells and never listed
  // here, so the registry answered "what connectors exist" with seven of
  // thirteen, and the one provider with live synced data (Little Green Light)
  // was missing. Registered 2026-09-23 for the Phil connector read bridge,
  // which derives one read capability per spec from this object. Behavior
  // neutral for `AdapterFactory`: every one of these slugs has a hand-written
  // case there that returns before `specFor` is consulted, and none declares
  // `baseUrl` or `auth`, so `SpecDrivenAdapter` would refuse them regardless.
  [blackbaudSpec.slug]: blackbaudSpec,
  [hubspotSpec.slug]: hubspotSpec,
  [kindfulSpec.slug]: kindfulSpec,
  [littlegreenlightSpec.slug]: littlegreenlightSpec,
  [mailchimpSpec.slug]: mailchimpSpec,
  [mondaySpec.slug]: mondaySpec,
  [neoncrmSpec.slug]: neoncrmSpec,
  // Registered for the same reason as the entries below, and refused by the same
  // guard: Financial Edge declares no `baseUrl` and no `auth`, so
  // `SpecDrivenAdapter` will not execute it and `AdapterFactory` keeps
  // dispatching the slug to `FinancialEdgeAdapter`. That refusal is correct and
  // must stay: the SKY host is one constant but the subscription key, the
  // rotating refresh token and the account-structure read that has to happen
  // before anything else are all `BlackbaudSkyAdapter`'s, not the generic
  // runtime's. The list endpoints themselves ARE walked by `fetchAll`.
  [financialedgeSpec.slug]: financialedgeSpec,
  // Registered for the same reason as Stripe below, and refused by the same
  // guard: Plaid declares no `baseUrl` and no `auth`, so `SpecDrivenAdapter`
  // will not execute it and `AdapterFactory` keeps dispatching the slug to
  // `PlaidAdapter`. That refusal is correct and must stay. Plaid's cursor AND
  // its credentials both ride in a POST body, one response carries three lists
  // plus a deletion instruction, and the cursor is a watermark across runs
  // rather than a position inside one walk; none of that is expressible in a
  // `PageSpec`. The executor is `../../plaid/transactionsSyncWalk.ts`, which
  // reuses the runtime's pure retry decisions. There is also no single base URL
  // to declare: Plaid issues a different host per environment.
  [plaidSpec.slug]: plaidSpec,
  // Registered for the same reason as Plaid and Stripe, and refused by the same
  // guard: QuickBooks declares no `baseUrl` and no `auth`, so `SpecDrivenAdapter`
  // will not execute it and `AdapterFactory` keeps dispatching the slug to
  // `QuickBooksAdapter`. That refusal is correct and must stay. QuickBooks
  // carries STARTPOSITION and MAXRESULTS inside the query TEXT rather than as
  // URL parameters, which no `PageSpec` can address, so the executor is
  // `../../adapters/quickbooks/queryWalk.ts`, which reuses the runtime's pure
  // paging and retry decisions. There is no single base URL to declare either:
  // the host differs by Intuit environment and every path is scoped to the org's
  // own realmId.
  [quickbooksSpec.slug]: quickbooksSpec,
  // Registered so a malformed Stripe spec fails when `AdapterFactory` loads
  // rather than only under test. It is deliberately NOT executable by
  // `SpecDrivenAdapter`: it declares no `baseUrl` and no `auth`, so the
  // fallback's guard refuses it and `AdapterFactory` throws exactly as it did
  // before this entry existed. That refusal is correct and must stay. Stripe's
  // reads go through the official SDK, which owns auth, idempotency and the
  // `stripeAccount` header that scopes a read to the connected organization,
  // executed by `../../stripe/listWalk.ts`. Adding a baseUrl and an auth block
  // here to "finish" it would route Stripe through raw HTTP with none of that.
  [stripeSpec.slug]: stripeSpec,
});

/** The spec for a slug, or undefined. Case-insensitive, matching AdapterFactory. */
export function specFor(slug: string): Readonly<ConnectorSpec> | undefined {
  return SPEC_REGISTRY[slug.toLowerCase()];
}
