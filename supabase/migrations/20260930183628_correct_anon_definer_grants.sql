-- Corrects 20260930182847 after the public-versus-staff classification.
--
-- find_similar_nonprofits is an intentional logged-out directory read.
-- Every column it returns is in the anon directory grant, and
-- 20260812174424 grants execute to anon. The staff revoke took that away.
--
-- get_nonprofits_in_viewport is the opposite. It is security definer and
-- returns contact_email, owner_id, plan_type, trust_score, google_rating,
-- and google_review_count. 20260805011044 revoked anon execute for that
-- reason. Live anon execute had returned. Revoke it again. authenticated
-- and service_role keep execute.

grant execute on function public.find_similar_nonprofits(text, double precision, integer, boolean)
  to anon;

revoke all on function public.get_nonprofits_in_viewport(double precision, double precision, double precision, double precision, integer, integer)
  from public, anon;
grant execute on function public.get_nonprofits_in_viewport(double precision, double precision, double precision, double precision, integer, integer)
  to authenticated, service_role;
