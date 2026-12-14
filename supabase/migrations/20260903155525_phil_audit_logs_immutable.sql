-- 20260903155525_phil_audit_logs_immutable.sql
--
-- Allocated by: npm run migrations:new -- phil_audit_logs_immutable
--
-- WHY THIS EXISTS. The Phil AI settings panel renders a card headed "Immutable
-- audit trails" (src/features/settings/components/phil-ai/AuditTrailCallout.tsx),
-- and the sentence under it reads:
--
--   "Every action Phil takes is logged in a tamper-proof audit log. See what was
--    generated, what data was accessed, who deleted what, and how reasoning was
--    constructed."
--
-- There are two tables behind that claim. On 2026-09-03 it was true of one of
-- them and false of the other.
--
-- public.audit_logs holds it, verified live with `npm run rls:truth`:
--
--   Audit logs are immutable      UPDATE  roles: authenticated  USING false
--   Audit logs cannot be deleted  DELETE  roles: authenticated  USING false
--
-- public.phil_audit_logs did not. Its four live policies were, verbatim:
--
--   Phil audit logs are deletable by users with capability
--     DELETE  permissive  roles: PUBLIC
--     USING       user_has_capability(nonprofit_id, 'feature:phil_ai'::text)
--   Phil audit logs are insertable by users with capability
--     INSERT  permissive  roles: PUBLIC
--     WITH CHECK  user_has_capability(nonprofit_id, 'feature:phil_ai'::text)
--   Phil audit logs are updatable by users with capability
--     UPDATE  permissive  roles: PUBLIC
--     USING       user_has_capability(nonprofit_id, 'feature:phil_ai'::text)
--     WITH CHECK  user_has_capability(nonprofit_id, 'feature:phil_ai'::text)
--   Phil audit logs are viewable by users with capability
--     SELECT  permissive  roles: PUBLIC
--     USING       user_has_capability(nonprofit_id, 'feature:phil_ai'::text)
--
-- WHAT AN ATTACKER COULD ACTUALLY DO. public.user_has_capability is the same
-- helper the read policy uses, so anyone who can READ this table can also
-- REWRITE and DELETE it. That is not an attacker who broke in. It is any
-- ordinary member of an organisation that has the Phil capability: the exact
-- population an audit trail exists to hold accountable. They could edit the
-- `changes` and `reasoning` of an entry that recorded what they did, or delete
-- the row outright, and the product would still tell them on the settings page
-- that the log is tamper-proof. The subject of the record held the eraser.
--
-- The INSERT side was the same defect pointed the other way. `actor_id`,
-- `actor_type`, `action_type` and `reasoning` are all caller-supplied, and the
-- INSERT policy scoped nothing but the organisation, so a capability holder
-- could also FORGE an entry attributed to any actor. Note this is where
-- phil_audit_logs differs from audit_logs rather than merely lagging it:
-- audit_logs keeps a client INSERT, but its policy is
-- `WITH CHECK ((SELECT auth.uid()) = user_id)`, so a caller can only write a
-- row about themselves. phil_audit_logs has no user_id column to scope an
-- insert to, so there is no self-scoped shape available and the correct posture
-- is that the browser does not write it at all. Forgery is tampering, so this
-- migration closes it in the same pass rather than leaving the card's claim
-- half true.
--
-- BLAST RADIUS TODAY: ZERO, and that is why this is safe to land unattended.
-- Both facts re-verified live on 2026-09-03 rather than taken from the brief:
--
--   select count(*) from public.phil_audit_logs;   ->  0
--
--   Nothing in src/, supabase/functions/ or scripts/ reads or writes the table.
--   The only repo references are docs, the generated src/types/supabase.ts, the
--   generated supabase/functions/org-data-export/lib/exportPlan.json, and one
--   comment in supabase/functions/_shared/philV3/core.ts noting that the real
--   implementation would write here.
--
-- So nothing breaks. The risk this closes is forward-looking: docs/engineering/
-- PHIL_V3_SPEC.md already lists public.phil_audit_logs as a WRITE surface for
-- Phil v3, so the day that sink is wired up is the day the settings card starts
-- lying, and it would start lying silently. Fixing an empty table costs one
-- migration. Fixing a populated one costs a migration plus an answer to the
-- question of which existing rows were already edited.
--
-- WHAT A READER MUST NOT ASSUME.
--
--   * Do NOT assume this file was applied. It is a statement of intent until
--     someone applies it and re-runs the verification block at the bottom
--     BY OBJECT. .claude/rules/security-truth.md is explicit that a migration
--     under supabase/migrations/ proves what someone wanted, never what runs.
--
--   * Do NOT assume this moves the SEC-06 ratchet. It does not, and that is
--     expected rather than a miss. SEC-06 counts anon/authenticated write
--     grants on an AUTHORITY TABLE, which securityDetectors.mjs defines as a
--     public table carrying a `role`, `owner_id` or `user_type` column.
--     Introspected live: phil_audit_logs carries id, created_at, nonprofit_id,
--     actor_type, actor_id, action_type, resource_type, resource_id, changes,
--     reasoning, and none of those three. So the detector never saw this table,
--     the count was 4 before this change and must still read 4 after it. A
--     number that HOLDS is the correct outcome here. If it rises, something
--     else regressed and it is not this.
--
--   * Do NOT assume the deny policies are what closes the hole. The revokes
--     are. Table grants sit UNDER row level security, so a role with no UPDATE
--     grant never reaches a policy at all. The policies are here so that
--     phil_audit_logs and audit_logs read identically to whoever audits them
--     next, and so that a future re-grant does not silently reopen this.
--
--   * Do NOT assume the normalizer trap applies here. It was checked, not
--     waved past. .claude/rules/security-truth.md records that the 2026-08-03
--     policy normalizer left 302 merged `_norm` policies, and that on a
--     normalized table dropping a source policy is a silent no-op because the
--     `_norm` copy keeps OR-ing the old predicate back in. Verified live:
--
--       select count(*) from pg_policy
--        where polrelid = 'public.phil_audit_logs'::regclass
--          and polname like '%_norm%';        ->  0
--
--     `rls:truth` also reported no overlapping permissive (role, command)
--     pairs on this table. There is nothing to OR the old predicates back in,
--     so the drops below actually take effect.
--
-- COMPOSITION. This fix depends on no layer it cannot see, which is the rule
-- .claude/rules/security-truth.md adds on top of introspection. Three named
-- dependencies, each introspected live on 2026-09-03:
--
--   1. service_role has pg_roles.rolbypassrls = true, so the intended writer
--      (an Edge function holding the service-role key) is unaffected by the
--      policies below. Its table grants are also left untouched. Losing that
--      property would leave the table with no writer at all, which would be
--      visible immediately rather than silently.
--   2. anon and authenticated hold USAGE and NOT CREATE on schema public, so
--      neither can define a function to hang off the TRIGGER privilege revoked
--      below. That revoke is therefore hygiene rather than a live hole being
--      closed, and it is scoped to this one table.
--   3. RLS is ENABLED on public.phil_audit_logs, so a verb with no permissive
--      policy is denied by default. That is what covers `anon` for UPDATE and
--      DELETE below: the deny policies are written `to authenticated` to match
--      audit_logs exactly, and anon is closed by the revoke plus default deny
--      rather than by a policy naming it. Stated rather than left implicit,
--      because a guard one role too narrow is the same defect class as the
--      guard one verb too narrow that this repo already shipped.
--
-- NOT DESTRUCTIVE. No table, column, index or row is touched. Four policy
-- definitions are replaced and a set of write grants that nothing uses is
-- revoked. src/types/supabase.ts is generated from schema shape, not from
-- policies or grants, so no types regeneration is owed.

-- ── UPDATE: replace the capability policy with the audit_logs deny ───────────
drop policy if exists "Phil audit logs are updatable by users with capability"
  on public.phil_audit_logs;

create policy "Phil audit logs are immutable"
  on public.phil_audit_logs
  for update
  to authenticated
  using (false);

-- ── DELETE: same ─────────────────────────────────────────────────────────────
drop policy if exists "Phil audit logs are deletable by users with capability"
  on public.phil_audit_logs;

create policy "Phil audit logs cannot be deleted"
  on public.phil_audit_logs
  for delete
  to authenticated
  using (false);

-- ── INSERT: the browser is not a writer of this table ────────────────────────
-- Append-only by service_role, which bypasses RLS. See the forgery paragraph
-- above for why the audit_logs shape (a self-scoped client insert) is not
-- available on a table with no user_id column.
drop policy if exists "Phil audit logs are insertable by users with capability"
  on public.phil_audit_logs;

create policy "Phil audit logs cannot be written from the browser"
  on public.phil_audit_logs
  for insert
  to anon, authenticated
  with check (false);

-- ── SELECT: deliberately NOT touched ─────────────────────────────────────────
-- "Phil audit logs are viewable by users with capability" stays exactly as it
-- is live:
--
--   SELECT  permissive  roles: PUBLIC
--   USING   user_has_capability(nonprofit_id, 'feature:phil_ai'::text)
--
-- Reading the log is the whole point of the settings card's "View audit ledger"
-- button, and the org-scoped capability check is the right predicate for it.
-- It is left alone rather than dropped and recreated identically, because a
-- recreate is a chance to get a predicate subtly wrong for no gain.

-- ── The grants, which are what actually closes it ────────────────────────────
-- On this database the default ACL grants browser roles everything on every new
-- relation, so a grant written in a migration is decoration unless the matching
-- revoke is written too. Live ACL before this migration:
--
--   anon=arwdxtm/postgres            (INSERT, SELECT, UPDATE, DELETE,
--   authenticated=arwdxtm/postgres    REFERENCES, TRIGGER, MAINTAIN)
--   service_role=arwdDxtm/postgres   (the same plus TRUNCATE)
--
-- SELECT is deliberately kept for both browser roles. Everything else goes.
revoke insert, update, delete, truncate, references, trigger
  on table public.phil_audit_logs
  from anon, authenticated;

comment on table public.phil_audit_logs is
  'Phil audit trail. APPEND ONLY, and written by service_role only: anon and '
  'authenticated hold SELECT and nothing else, and the UPDATE, DELETE and INSERT '
  'policies all deny. This is the table behind the "Immutable audit trails" card '
  'on the Phil AI settings panel, so a write grant added here makes that copy '
  'false. Before changing anything on this table, run '
  'npm run rls:truth -- public.phil_audit_logs.';

-- ── Post-apply verification (run these, do not assume) ───────────────────────
--
-- 1. The four policies read as the deny set, and the drops were not no-ops:
--      npm run rls:truth -- public.phil_audit_logs
--    Expect exactly four policies: "Phil audit logs are immutable" (UPDATE,
--    authenticated, USING false), "Phil audit logs cannot be deleted" (DELETE,
--    authenticated, USING false), "Phil audit logs cannot be written from the
--    browser" (INSERT, anon+authenticated, WITH CHECK false), and the unchanged
--    SELECT policy. Expect NO policy whose name contains "by users with
--    capability" for update, delete or insert, and no `_norm` policy.
--
-- 2. The grants are gone, which is the part that matters:
--      select r.role,
--             has_table_privilege(r.role, 'public.phil_audit_logs', 'SELECT')   as sel,
--             has_table_privilege(r.role, 'public.phil_audit_logs', 'INSERT')   as ins,
--             has_table_privilege(r.role, 'public.phil_audit_logs', 'UPDATE')   as upd,
--             has_table_privilege(r.role, 'public.phil_audit_logs', 'DELETE')   as del
--        from (values ('anon'), ('authenticated'), ('service_role')) r(role);
--    Expect anon and authenticated: sel t, ins f, upd f, del f.
--    Expect service_role: all four t. If service_role lost anything, STOP:
--    the intended writer is the one caller that must keep working.
--
-- 3. The ratchet HOLDS rather than falls, for the reason given in the header:
--      npm run security:posture
--    Expect SEC-01 0, SEC-02 0, SEC-06 4, all "held". A rise is a regression
--    somewhere else, not here.
--
-- 4. Nothing was reading it, so there is no behavioural check to run against
--    the product. Confirm that is still true before applying:
--      grep -rn "phil_audit_logs" --exclude-dir=node_modules --exclude-dir=.git .
--    Expect docs, the two generated files, and the philV3/core.ts comment. If a
--    real writer has appeared since 2026-09-03, it is a service-role Edge
--    caller or it is a bug, and this migration is the thing that will surface
--    which.
