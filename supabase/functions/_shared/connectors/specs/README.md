# Connector specs

One `<slug>.ts` per connector in this directory, each exporting a
`defineConnector({...})` call. `ls` this directory for the current set; the
list changes every time a connector cell lands, which is why no count is
written here.

**Two execution paths**, and which one a connector takes is a property of its
spec rather than of this directory:

- **Its own adapter, which is every shipped spec today.** A retrofit spec is
  imported directly by the adapter it retrofits, and that adapter walks the
  declared endpoints through [`../runtime/restApiKey.ts`](../runtime/restApiKey.ts),
  where paging and retry are solved once for everyone (K4).
  [`index.ts`](./index.ts) additionally registers specs by slug for the
  `AdapterFactory` fallback, where `SpecDrivenAdapter` executes a spec with no
  provider-specific code at all. That fallback requires a spec to declare
  `baseUrl` and `auth`, and **no spec in this directory declares either yet**,
  so `specFor` dispatches nothing today: it is the seam C0.1 built. The same
  fallback is a live route through `AdapterFactory.resolveAdapter`, which
  `integration-api` calls to execute a human-confirmed dynamic `ConnectorSpec`
  an org has stored in `integration_connectors.settings`. The registry is also
  not yet a complete list of this directory, so read `ls` for what specs exist
  and `index.ts` for what the factory can reach.
- **A connector that owns its transport.** Stripe declares no `baseUrl` and no
  `auth`, so `AdapterFactory` deliberately refuses it: the official SDK owns
  auth, idempotency and the `stripeAccount` header that scopes a read to the
  connected organization. Its executor is
  [`../../stripe/listWalk.ts`](../../stripe/listWalk.ts), the SDK-shaped twin of
  `fetchAll` that walks `has_more` / `starting_after` and reuses the same pure
  retry decisions from [`../runtime/retry.ts`](../runtime/retry.ts). Its spec is
  a description a reviewer holds that walker against, and the tests pin the two
  together so they cannot drift.

Stripe is also why `PageSpec` carries `cursorFrom: 'last_item_id'`: its cursor
is not in the response body at all, but the id of the last object on the page,
and the walk ends on `has_more: false`, usually on a completely full page.

A spec is the single source of truth for its connector. Everything else, the
catalog row, the dispatch entry, the Connect UI branch, the capability
registration, is derived from it or checked against it. The program that fills
this directory is [`docs/product/CONNECTOR_PROGRAM.md`](../../../../../docs/product/CONNECTOR_PROGRAM.md).

- Types and the reasoning: [`../types.ts`](../types.ts)
- What is rejected at authoring time: [`../defineConnector.ts`](../defineConnector.ts)
- Why status is computed rather than declared: [`../readiness.ts`](../readiness.ts)
- Paging, retry and the walk itself: [`../runtime/`](../runtime/)
- Credential names, checked against the secret store: `npm run connector:creds`
