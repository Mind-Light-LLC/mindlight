-- 20261007025423_phil_audit_logs_actor_activity_index.sql
--
-- Allocated by: npm run migrations:new -- phil_audit_logs_actor_activity_index
--
-- What: one btree index on public.phil_audit_logs
-- (nonprofit_id, actor_id, created_at desc). Additive only. No table, column,
-- policy, grant or row changes.
--
-- Why: Settings now shows each connected outside agent's activity (phil-ops
-- `agent-activity-list`). Every MCP read writes one phil_audit_logs row with
-- actor_id = 'mcp.key.<key id>', and the activity view reads one key's rows in
-- one organization, newest first, a page at a time with a created_at cursor.
-- The only index on the table today is on nonprofit_id alone, so that read
-- would scan and sort every audit row of the organization. This index answers
-- it in index order.
--
-- Lock time: `create index concurrently` avoids the write lock, but it cannot
-- run inside a transaction, and the land applies each migration file in one.
-- So this is a plain `create index`, which holds a SHARE lock on the table
-- (reads continue, inserts wait) for the length of the build. Measured live on
-- 2026-10-07 02:51 UTC: 1322 rows, 1328 kB total relation size. At that size
-- the build takes milliseconds. Re-measure before applying if this file sits
-- unapplied long enough for the table to grow past about a million rows.
--
-- Idempotent: `if not exists`, so a re-apply is a no-op.

create index if not exists idx_phil_audit_logs_nonprofit_actor_created
  on public.phil_audit_logs (nonprofit_id, actor_id, created_at desc);
