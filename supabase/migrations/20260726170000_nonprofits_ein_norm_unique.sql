-- Make the duplicate that started all of this impossible at the database level.
--
-- public.nonprofits already carries UNIQUE (ein), and it did not help: the two onboarding arms
-- wrote '952669400' and '95-2669400', which are two distinct strings, so the index never fired
-- and All Peoples Community Center was onboarded twice.
--
-- ein_norm is GENERATED ALWAYS as the digits of ein, so a unique index on it catches the case
-- the ein index structurally cannot. With the format check from the preceding migration this is
-- belt and braces, but it is the constraint that actually expresses the invariant: one row per
-- legal entity.
--
-- Partial, because ein_norm is the empty string rather than null when ein is null (the
-- generated expression coalesces). Seven rows currently sit at '': six test fixtures and the
-- retired All Peoples duplicate. Those are legitimately not-yet-identified rows, not
-- collisions, so they are excluded rather than blocked.
--
-- Replaces the non-unique index created in 20260726155222, which was a placeholder while the
-- duplicate pair still existed.

drop index if exists public.idx_nonprofits_ein_norm;

create unique index if not exists idx_nonprofits_ein_norm_unique
  on public.nonprofits (ein_norm)
  where ein_norm is not null and ein_norm <> '';

comment on index public.idx_nonprofits_ein_norm_unique is
  'One nonprofits row per legal entity. Catches the same EIN written in two formats, which UNIQUE (ein) cannot. Rows with no EIN yet (ein_norm = '''') are excluded.';
