-- Composite index for the workspace's Phil-usage read.
--
-- The query (src/api/domains/philUsage.ts, listRecentPhilTurns) is:
--
--   select id, created_at, status, metadata from public.audit_logs
--   where nonprofit_id = $1 and action = 'phil.v3.turn'
--   order by created_at desc limit 100
--
-- audit_logs already carries idx_audit_logs_nonprofit_id (nonprofit_id) and
-- idx_audit_logs_created_at (created_at desc). NEITHER IS CHOSEN. Measured on
-- prod 2026-08-15 as `authenticated`, with the org and action predicates
-- present and RLS applied:
--
--   Index Scan using idx_audit_logs_created_at  ...  86.9 ms, 1783 buffers
--     Filter: nonprofit_id = $1 AND action = $2 AND <rls predicate>
--     Rows Removed by Filter: 2945
--
-- The planner walks the global created_at index in date order and discards
-- 2,945 rows to produce 100, because the only ordered index has no way to skip
-- another org's rows and the only selective index has no ordering, so using it
-- would mean sorting every matching row before the LIMIT. That is the classic
-- "the index exists and the planner will not take it" shape: it is not fixed by
-- adding a fourth single-column index, only by one index that carries the
-- equality columns AND the sort column, in that order.
--
-- With (nonprofit_id, action, created_at desc) the equality legs become an
-- index condition and the scan stops after 100 entries, so the work becomes
-- O(limit) instead of O(rows scanned before 100 survive the filter).
--
-- WHY THIS GETS WORSE ON ITS OWN. audit_logs is append-only: 19,144 lifetime
-- inserts, 15,212 rows live, one row per terminal Phil turn. `Rows Removed by
-- Filter` scales with the table, not with the org, so this query slows down as
-- the audit trail grows even if concurrency never rises. It is the query that
-- degrades with TIME; the map read is the one that degrades with LOAD.
--
-- WRITE COST, stated rather than assumed. This adds one index to a table that
-- takes an insert on every Phil turn. Three narrow columns over 15,212 rows is
-- roughly 500 kB and one extra btree descent per insert. That is a real cost
-- and it is bought deliberately: the read is user-facing and the write is not.
--
-- NOT `CONCURRENTLY`, deliberately. No migration in this repo uses it, and the
-- apply path wraps a migration in a transaction, where CONCURRENTLY errors
-- outright. audit_logs is 7.9 MB, so a plain build takes tens of milliseconds
-- and the ACCESS EXCLUSIVE lock it holds is shorter than the query it fixes.
-- Reach for CONCURRENTLY on this table when it is large enough that the build
-- outlasts a request, not before.
--
-- Additive. Creates nothing, drops nothing, rewrites no row.

create index if not exists idx_audit_logs_nonprofit_action_created
  on public.audit_logs (nonprofit_id, action, created_at desc);

comment on index public.idx_audit_logs_nonprofit_action_created is
  'Serves listRecentPhilTurns: equality on (nonprofit_id, action) plus the created_at DESC sort, so the LIMIT stops the scan. Verified 2026-08-15 against the live plan, which was discarding 2945 rows per call via idx_audit_logs_created_at.';
