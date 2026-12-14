# features/status

The public platform status page at `/status`. Signed-out by design: a visitor must be able to read it during an outage, without an account.

## What it renders

- **Live component health**, checked at page load and re-polled every minute: web, API, database, authentication, and the Phil assistant.
- **Daily uptime history** for the last 90 days, one bar per day.
- **Incident log**, human-written and explicitly published.
- **Service targets**, which are internal targets and not a contractual SLA. See [`docs/operations/SERVICE_LEVEL_TARGETS.md`](../../../docs/operations/SERVICE_LEVEL_TARGETS.md).

## Where the data comes from

`statusPublicApi.snapshot()` calls the `status-public` Edge function, whose `snapshot` action is intentionally unauthenticated. One round trip returns components, live checks, uptime, and incidents.

Uptime history is not computed here. The `status-sampler` pg_cron job calls `status-public` with `action: 'record'` every 5 minutes; that path is service-role only. It writes verdicts to the private `prod_truth_heartbeat` table and rolls the day up into the publicly readable `status_uptime_daily`. The raw heartbeat carries ops detail and never leaves the service-role boundary.

## Two invariants worth keeping

**A day nobody sampled is not a good day.** `uptime_pct` is null for unsampled days, `uptimeSeries` renders those as gaps, and `windowUptime` averages over measured days only. Treating a gap as 100% would let a broken sampler report perfect health, which is the exact false green this page exists to avoid.

**The banner reports the worst component, not an average.** Averaging lets one broken thing hide behind four working ones, which is how a status page ends up saying "all systems operational" during an outage. `statusModel.test.ts` guards both of these.

## Known limitation

This page runs on the infrastructure it reports on, so a total platform outage takes it offline too. That is stated on the page rather than hidden. Independent off-platform monitoring is step 4 in the service-targets document.

## Layout

| Path                                | Role                                                                    |
| ----------------------------------- | ----------------------------------------------------------------------- |
| `StatusPage.tsx`                    | The page. Owns the loading, error, and empty states.                    |
| `statusModel.ts`                    | Pure derivations: worst-status rollup, dense uptime series, formatting. |
| `hooks/useStatusSnapshot.ts`        | Fetch plus one-minute poll.                                             |
| `components/StatusComponentRow.tsx` | One component card.                                                     |
| `components/StatusUptimeBar.tsx`    | The 90-day bar strip.                                                   |
| `components/StatusIncidentList.tsx` | Incident history and its empty state.                                   |

Import through the barrel: `import { StatusPage } from '@features/status'`.
