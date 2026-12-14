-- Discovery Map first-open walkthrough: record when a signed-in user has
-- finished or skipped the tour, so it never shows twice on the same account.
-- Additive and reversible. No RLS change needed: the existing {public} FOR ALL
-- "Users can manage their own profile" policy (USING id = auth.uid()) already
-- covers ordinary self-writes to this column, and
-- tr_enforce_profile_authority_columns only guards role/user_type, so this
-- column is unaffected by that trigger.

alter table public.profiles
  add column if not exists map_tour_seen_at timestamptz;

comment on column public.profiles.map_tour_seen_at is
  'Timestamp the signed-in user finished or skipped the Discovery Map first-open walkthrough. Null means not yet shown. Written by the client for auth.uid() only via the existing self-manage profile policy; anonymous visitors track this in localStorage and it merges here on first sign-in.';
