# API Layer

> All data access flows through this layer. Components never call Supabase directly.

## Architecture

```
Component → Hook (src/hooks/) → Domain (src/api/domains/) → Client (src/api/client.js) → Supabase
```

## Files

| File          | Purpose                                                                                        |
| ------------- | ---------------------------------------------------------------------------------------------- |
| `client.js`   | Core CRUD wrapper around Supabase (`list`, `insert`, `update`, `delete`, `upload`, `auditLog`) |
| `client.d.ts` | TypeScript type definitions for the client                                                     |
| `index.js`    | Barrel export — imports all domain modules and re-exports as a unified `api` object            |
| `index.d.ts`  | TypeScript type definitions for the barrel export                                              |

## Domains (`api/domains/`)

Each domain owns the business logic for one product area:

| Domain            | Responsibility                                |
| ----------------- | --------------------------------------------- |
| `dashboard.js`    | Profile fetching, nonprofit CRUD, settings    |
| `financials.js`   | Revenue, expenses, Plaid integration          |
| `email.js`        | Transactional email (welcome, invite, alerts) |
| `intelligence.js` | Phil AI, semantic search                      |
| `nonprofits.js`   | Nonprofit discovery, enrichment, verification |
| `socialData.js`   | Social media data aggregation                 |
| `grants.js`       | Grant opportunity CRUD                        |
| `integrations.js` | Third-party connection management             |
| `actions.js`      | Audit-logged state mutations                  |
| `impact.js`       | Impact measurement and portfolio              |
| `profile.js`      | User profile management                       |
| `social.js`       | Social sharing and engagement                 |
| `storage.js`      | File upload and asset management              |

## Usage

```jsx
import { api } from '@api/client';

// Direct client usage
const data = await api.list('nonprofits', { column: 'status', value: 'active' });
const result = await api.insert('nonprofits', { name: 'Example' });

// Domain usage (preferred)
import { dashboardApi } from '@api';
const profile = await dashboardApi.getProfile(userId);
```

## Rules

1. **Never import `supabase` in a component** — always go through `api/client.js` or a domain module.
2. **Domain modules handle data transformation** — components receive clean, ready-to-render data.
3. **Every state mutation should call `api.auditLog()`** for the audit trail.
4. **Tests are co-located** — `dashboard.test.js` next to `dashboard.js`.
