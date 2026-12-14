-- Atomic bulk roster import.
--
-- Why this exists
--   The case-management spine's `bulkImport` (nonprofit-api edge function,
--   lib/caseSpineRoster.ts) used to commit its write as two separate,
--   unguarded PostgREST statements — first all `people` rows, then their
--   `program_enrollments` rows — with no transaction, cleanup, or idempotency
--   guard. A failure of the second statement stranded the just-inserted people
--   as orphans (up to BULK_IMPORT_CAP = 500 rows that never appear on any
--   program roster), and a retry — a re-click of "Import N Records" or the API
--   client's transport-error fallback re-sending the identical body — silently
--   duplicated the entire roster, corrupting downstream people-served reporting.
--   The previous (pre-spine) implementation was a single atomic insert into
--   program_beneficiaries, so a failed import left nothing behind; the
--   rewrite lost that guarantee.
--
-- The fix
--   A single SECURITY DEFINER rpc that inserts people + program_enrollments in
--   one transaction (all-or-nothing), validates the program belongs to the
--   organization BEFORE any write (closing the deterministic orphan trigger:
--   a stale/foreign program_id used to let the people insert succeed while
--   the enrollment insert failed the program-existence RLS check), and folds
--   retries of an IDENTICAL import body onto existing rows:
--     * people:        source_record_id = 'bulk:' || md5(p_rows::text) || ':' || n
--                      collides on idx_people_fold_source on a retry, so the
--                      previously committed person is reused (ON CONFLICT DO
--                      UPDATE touches updated_at so RETURNING yields the id for
--                      both the new and the folded row).
--     * enrollments:   ON CONFLICT (program_id, person_id) WHERE exited_at IS NULL
--                      DO NOTHING keeps the original open enrollment (and any
--                      service_events recorded against it) on a retry.
--   The batch hash is over the NORMALIZED person content the edge function
--   derives (not the server-set nonprofit_id / created_by / source_system),
--   so a retry that re-sends the same body reuses the same deterministic
--   source_record_id set and folds; a different body hashes differently and
--   creates fresh people, matching the deliberate non-uniqueness of email.
--
-- Conventions follow public.people_served_count / public.record_pledge_payment_total:
--   SECURITY DEFINER, search_path = '', membership checked on the first line,
--   auth.uid() for the actor, revoke-then-grant to authenticated only, and an
--   aggregate/row JSON return (never an unguarded row dump).

create or replace function public.bulk_import_roster(
  p_nonprofit_id text,
  p_program_id uuid,
  p_rows jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_batch text;
  v_person_ids uuid[];
begin
  if v_actor is null then
    raise exception 'Sign in to import a roster' using errcode = '42501';
  end if;
  if p_nonprofit_id is null or btrim(p_nonprofit_id) = '' or p_program_id is null then
    raise exception 'programId and nonprofit are required' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'beneficiaries must be an array' using errcode = '22023';
  end if;
  -- Defense in depth: the edge router already gates manage-programs on
  -- membership, but a SECURITY DEFINER function bypasses RLS, so it must
  -- authorize itself exactly like people_served_count does.
  if not (coalesce(_internal.is_member_of_tenant(p_nonprofit_id), false)
    or coalesce(_internal.is_platform_admin(), false)) then
    raise exception 'Organization membership is required to import a roster' using errcode = '42501';
  end if;

  -- Program must exist and belong to this nonprofit BEFORE any write. This is
  -- the deterministic orphan trigger the old code never checked: a
  -- stale/deleted/cross-nonprofit program_id let the people insert succeed
  -- (people_insert_member does not reference the program) and then failed the
  -- program_enrollments_insert_member program-existence clause, stranding
  -- every person just inserted.
  perform 1 from public.nonprofit_programs np
    where np.id = p_program_id and np.nonprofit_id = p_nonprofit_id;
  if not found then
    raise exception 'Program % not found for this organization', p_program_id using errcode = '22023';
  end if;

  -- Deterministic per-batch, per-row idempotency key. md5(p_rows::text) is
  -- stable for an identical import body (jsonb stores keys sorted and the
  -- array order is preserved), so a retry re-sending the same rows derives the
  -- same source_record_id set and folds onto the existing rows.
  v_batch := 'bulk:' || md5(p_rows::text);

  -- 1. People. ON CONFLICT DO UPDATE (a touch of updated_at) makes RETURNING
  --    yield the id for BOTH newly inserted and previously folded rows, so the
  --    caller never needs a second lookup to resolve existing people on retry.
  with ins as (
    insert into public.people (
      nonprofit_id, display_name, first_name, last_name, email, phone, city, state,
      restricted, notes, source_system, source_record_id, created_by
    )
    select
      p_nonprofit_id,
      coalesce(nullif(r->>'display_name', ''), 'Unknown'),
      nullif(r->>'first_name', ''),
      nullif(r->>'last_name', ''),
      nullif(r->>'email', ''),
      nullif(r->>'phone', ''),
      nullif(r->>'city', ''),
      nullif(r->>'state', ''),
      coalesce((r->>'restricted')::boolean, false),
      nullif(r->>'notes', ''),
      'import',
      v_batch || ':' || (ord - 1)::text,
      v_actor
    from jsonb_array_elements(p_rows) with ordinality as rows(r, ord)
    on conflict (nonprofit_id, source_system, source_record_id) where source_record_id is not null
    do update set updated_at = now()
    returning id
  )
  select coalesce(array_agg(id), ARRAY[]::uuid[]) into v_person_ids from ins;

  -- 2. Enrollments. One active enrollment per imported person, idempotent via
  --    idx_program_enrollments_open_once: a retry re-sending the same batch
  --    folds onto the existing open enrollment. ON CONFLICT DO NOTHING keeps
  --    the original enrollment (and any service_events recorded against it);
  --    nothing is deleted, so a retry never wipes recorded service history.
  insert into public.program_enrollments (
    nonprofit_id, program_id, person_id, status, owner_profile_id, enrolled_at,
    created_by, source_system
  )
  select p_nonprofit_id, p_program_id, u.id, 'active', v_actor, current_date, v_actor, 'import'
  from unnest(v_person_ids) as u(id)
  on conflict (program_id, person_id) where exited_at is null
  do nothing;

  -- 3. Return the active enrollments for this batch in input order, joined to
  --    people, so the edge function maps them straight onto beneficiary views.
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', e.id,
        'program_id', e.program_id,
        'person_id', e.person_id,
        'status', e.status,
        'stage', e.stage,
        'owner_profile_id', e.owner_profile_id,
        'enrolled_at', e.enrolled_at,
        'exited_at', e.exited_at,
        'exit_reason', e.exit_reason,
        'notes', e.notes,
        'people', jsonb_build_object(
          'id', p.id,
          'display_name', p.display_name,
          'first_name', p.first_name,
          'last_name', p.last_name,
          'email', p.email,
          'phone', p.phone,
          'city', p.city,
          'state', p.state,
          'restricted', p.restricted,
          'notes', p.notes
        )
      )
      order by array_position(v_person_ids, e.person_id)
    )
    from public.program_enrollments e
    join public.people p on p.id = e.person_id
    where e.program_id = p_program_id
      and e.exited_at is null
      and e.person_id = any(v_person_ids)
  ), '[]'::jsonb);
end $$;

revoke all on function public.bulk_import_roster(text, uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.bulk_import_roster(text, uuid, jsonb) to authenticated;

comment on function public.bulk_import_roster(text, uuid, jsonb) is
  'Atomic, idempotent bulk roster import: inserts people + program_enrollments in a single transaction (SECURITY DEFINER). Authorizes the caller, validates the program belongs to the nonprofit BEFORE any write, then folds retries of an identical import body onto existing rows through idx_people_fold_source (people) and idx_program_enrollments_open_once (enrollments). Returns the active enrollments with embedded people for the imported batch, in input order.';
