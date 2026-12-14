-- 20260805185734_public_profile_layout.sql
--
-- Adds public_profile_layout to public.nonprofits: the ordered list of blocks a
-- nonprofit composes its Discovery Map profile from, and which of them are on.
--
-- Why a new column instead of a key inside the existing `appearance` jsonb.
-- `appearance` is written by the Appearance subtab and read by resolveOrgTheme;
-- it answers how the profile is styled. Composition order answers what the
-- profile contains. Two editors writing one jsonb is a lost-update the first
-- time both subtabs are open, and a bad layout should be clearable without
-- touching brand. See .claude/plans/2026-08-05-public-profile-composer/schema-attestation.md
--
-- Shape (validated in the application by resolveProfileLayout, deliberately not
-- by a check constraint, because the block vocabulary is owned by the client and
-- will grow faster than migrations):
--   [{ "id": "programs", "on": true }, { "id": "give", "on": true }, ...]
--
-- NULL is the meaningful default and is not backfilled: it means "this
-- organization has never opened the composer", and resolveProfileLayout renders
-- the built-in order for it. Every existing profile therefore renders exactly as
-- it does today, and an organization opts in by dragging something.
--
-- No GRANT statement, and that is deliberate rather than an omission: anon
-- already holds SELECT on all 178 columns of public.nonprofits, so this column
-- inherits the read it needs. If the column restriction in
-- 20260624213029_restrict_anon_nonprofit_columns.sql is ever actually applied,
-- public_profile_layout must be in its allowlist or every public profile
-- silently falls back to the built-in order.
--
-- Additive, nullable, no data rewritten. RLS on public.nonprofits is unchanged:
-- this column is covered by the existing table policies and adds no new one.

alter table public.nonprofits
  add column if not exists public_profile_layout jsonb;

comment on column public.nonprofits.public_profile_layout is
  'Ordered Discovery Map profile blocks: [{id, on}]. NULL means never composed, render the built-in order. Validated in the application (resolveProfileLayout), not by constraint.';
