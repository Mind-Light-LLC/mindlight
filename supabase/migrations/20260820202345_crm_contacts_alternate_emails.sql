-- Let a constituent hold more than one email address.
--
-- Donor identity in this workspace is email-first (see donorKey.ts: "there is no
-- donors table", the key is the normalized email). crm_contacts holds exactly
-- ONE email and a unique index on (nonprofit_id, email), so a donor who gives
-- from a home address one year and a work address the next becomes two donors,
-- permanently, and every total built on top of that is computed off the split.
--
-- CRM exports carry several typed email columns (home, work, alternate, spouse)
-- and are the normal way this happens: the same human appears under different
-- columns across years.
--
-- A COLUMN, NOT A NEW TABLE, and that is deliberate. A crm_contact_emails table
-- would need its own RLS policies over donor PII, which is a red-tier change
-- needing a named human. This column sits inside a row the existing three
-- crm_contacts policies already govern, so reachability is unchanged: the same
-- nonprofit_team membership predicate that gates the row gates this field, and
-- anon (which holds a SELECT grant here) still resolves auth.uid() to null and
-- reads no rows.
--
-- Additive, non-destructive, no backfill. The default is an empty array, so
-- every one of the 4214 existing contacts keeps working with no rewrite.
--
-- The primary `email` column stays authoritative and keeps its unique index.
-- This is the set of ADDITIONAL addresses that resolve to the same person, so
-- an incoming import row can be matched on any of them.

alter table public.crm_contacts
  add column if not exists alternate_emails text[] not null default '{}';

comment on column public.crm_contacts.alternate_emails is
  'Additional email addresses that resolve to this constituent, normalized lowercase. The primary address stays in `email`. Import matches an incoming row against `email` OR any entry here, so a donor who gives from a work address and a home address stays one donor.';

-- Lets the importer find a contact by any of its addresses without a table scan
-- per row. GIN over text[] is the containment index for `alternate_emails && $1`.
create index if not exists idx_crm_contacts_alternate_emails
  on public.crm_contacts using gin (alternate_emails);
