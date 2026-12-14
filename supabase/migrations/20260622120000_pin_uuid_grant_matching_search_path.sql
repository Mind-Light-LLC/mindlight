-- Pin search_path on match_grant_opportunities_for_nonprofit(uuid, integer, boolean)
--
-- Context:
--   20260528181542 pinned search_path = (public, extensions, pg_temp) on the
--   (text, integer, boolean, boolean) overload. 20260601080000 then reintroduced
--   the (uuid, integer, boolean) overload as SECURITY DEFINER STABLE WITHOUT a
--   search_path and GRANTed EXECUTE to authenticated. A SECURITY DEFINER function
--   with a mutable search_path that any authenticated user can call is a
--   privilege-escalation surface: name resolution can be hijacked inside a body
--   that runs as the function owner.
--
-- Fix:
--   Pin the same (public, extensions, pg_temp) search_path on the uuid overload.
--   pgvector lives in extensions and the body uses unqualified vector operators.
--   ALTER FUNCTION ... SET is idempotent and non-destructive.

ALTER FUNCTION public.match_grant_opportunities_for_nonprofit(uuid, integer, boolean)
  SET search_path = public, extensions, pg_temp;
