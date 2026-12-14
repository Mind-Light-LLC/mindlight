-- Revoke browser-role write grants on credential-bearing tables.
--
-- WHAT WAS WRONG. anon AND authenticated each held the full write set
-- (INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER) on five tables that
-- carry bearer secrets or their hashes:
--
--   nonprofit_phil_api_keys       org API keys (mlk_phil_), key_hash + scopes
--   mcp_tokens                    user-scoped MCP tokens, dead (0 rows, 0 code)
--   event_checkin_tokens          event check-in bearer tokens
--   phil_token_meter_events       usage telemetry
--   phil_token_meter_monthly_v1   view over the above
--
-- Third occurrence of "every new table is born granted to anon and
-- authenticated". Revoking anon alone is the trap; both are revoked here.
--
-- WHY RLS DID NOT ALREADY COVER IT. RLS is enabled on four of the five and the
-- policies are sound, so the PostgREST row path is genuinely gated. TRUNCATE is
-- NOT subject to row-level security, so a TRUNCATE grant is unreachable by RLS
-- no matter how good the policies are. phil_token_meter_monthly_v1 is a view
-- and carries no RLS at all.
--
-- WHY THIS BREAKS NOTHING. Verified before writing: no code under src/ or api/
-- references any of these five tables (generated types aside). Every live
-- access path is an edge function holding the service-role key, which bypasses
-- grants and RLS alike:
--   nonprofit_phil_api_keys -> _shared/philApiAuth.ts, phil-ops/index.ts
--   event_checkin_tokens    -> event-checkin/index.ts
--   phil_token_meter_*      -> no runtime reader at all, migrations only
--   mcp_tokens              -> nothing, anywhere
--
-- WHAT IS DELIBERATELY KEPT. authenticated retains SELECT on the three tables
-- whose RLS scopes reads to org members, so the existing read policies stay
-- meaningful rather than becoming inert. A SELECT there returns a SHA-256 hash,
-- never a usable secret. anon retains nothing on any of them.
--
-- mcp_tokens is stripped completely including SELECT: it holds zero rows, is
-- referenced by no code, and is keyed on user_id rather than nonprofit_id, so
-- it encodes an abandoned user-scoped design. Dropping the table is destructive
-- and stays with a human; locking it is not.
--
-- NOT VISIBLE TO SEC-06. The detector's authority-table heuristic keys on a
-- column named role, owner_id or user_type. None of these five has one, so the
-- posture count will not move when this lands. That blind spot is real and is
-- being fixed separately; this migration closes the hole itself.

begin;

-- ── org API keys ────────────────────────────────────────────────────────
revoke insert, update, delete, truncate, references, trigger
  on public.nonprofit_phil_api_keys from anon, authenticated;
revoke select on public.nonprofit_phil_api_keys from anon;

-- ── event check-in bearer tokens ────────────────────────────────────────
revoke insert, update, delete, truncate, references, trigger
  on public.event_checkin_tokens from anon, authenticated;
revoke select on public.event_checkin_tokens from anon;

-- ── usage telemetry ─────────────────────────────────────────────────────
revoke insert, update, delete, truncate, references, trigger
  on public.phil_token_meter_events from anon, authenticated;
revoke select on public.phil_token_meter_events from anon;

revoke insert, update, delete, truncate, references, trigger
  on public.phil_token_meter_monthly_v1 from anon, authenticated;
revoke select on public.phil_token_meter_monthly_v1 from anon;

-- ── dead user-scoped MCP token table: strip entirely ────────────────────
revoke all on public.mcp_tokens from anon, authenticated;

commit;
