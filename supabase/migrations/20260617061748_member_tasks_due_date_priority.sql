-- Add due_date + priority to nonprofit_member_tasks so the Home "Needs you" inbox
-- can show real assigned tasks with a deadline and a priority, and rank by them.
--
-- Additive and idempotent. RLS and the existing read/insert/update policies are
-- unchanged: these are non-sensitive internal task fields (no donor, payment, or
-- PII). Existing rows backfill to priority 'medium' and a null due_date.

alter table public.nonprofit_member_tasks
  add column if not exists due_date timestamptz;

alter table public.nonprofit_member_tasks
  add column if not exists priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high'));
