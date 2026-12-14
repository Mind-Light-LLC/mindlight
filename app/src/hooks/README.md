# Custom Hooks

> Reusable stateful logic extracted from components.

## Naming Convention

All hooks follow `use<Resource>.js` naming:

```
useGrants.js        → Grant data fetching + state
useGrants.test.jsx  → Tests (co-located)
```

## Hook Inventory

### Data Fetching Hooks

| Hook                 | Purpose                                                         |
| -------------------- | --------------------------------------------------------------- |
| `useNonprofits`      | Progressive nonprofit loading for the map (primary data source) |
| `useGrants`          | Grant opportunities CRUD                                        |
| `useCampaigns`       | Campaign management                                             |
| `useDonations`       | Donation history and totals                                     |
| `useEvents`          | Event data fetching                                             |
| `useFunds`           | Fund allocation tracking                                        |
| `useGoals`           | Goal progress tracking                                          |
| `useFinancialData`   | Financial dashboard data                                        |
| `useImpactPortfolio` | Impact portfolio metrics                                        |
| `useTeamChat`        | Real-time team chat (Supabase Realtime)                         |
| `useReportData`      | Report generation data                                          |

### Integration Hooks

| Hook                | Purpose                              |
| ------------------- | ------------------------------------ |
| `usePlaidAccounts`  | Plaid bank account connections       |
| `useStripeCheckout` | Stripe payment session creation      |
| `useStripePricing`  | Stripe pricing data for billing page |

### Utility Hooks

| Hook                 | Purpose                               |
| -------------------- | ------------------------------------- |
| `useOrganization`    | Organization context resolution       |
| `useOrgSnapshot`     | Organization dashboard snapshot       |
| `useResourceLimit`   | Tier-based resource limit enforcement |
| `useFavorites`       | User favorite nonprofits              |
| `useCascadeMutation` | Cascading delete/archive operations   |

## Rules

1. **One resource per hook** — don't mix grants and campaigns in the same hook.
2. **Co-locate tests** — `useMyHook.test.jsx` next to `useMyHook.js`.
3. **Use React Query** for server state — no manual loading/error state when possible.
4. **Domain logic belongs in `api/domains/`** — hooks orchestrate, domains compute.
