-- Public test org: align one profile as nonprofit admin + team admin.
-- Run after the account exists in `auth.users` / `public.profiles`.
-- Match email: dpujara@mindlight.studio (change `v_email` if your login differs).
-- Sets `user_type` to `nonprofit_admin` so dashboard access matches a real org.

DO $$
DECLARE
  v_profile_id uuid;
  v_email text := 'dpujara@mindlight.studio';
BEGIN
  SELECT id
  INTO v_profile_id
  FROM public.profiles
  WHERE lower(coalesce(email, '')) = lower(v_email)
  LIMIT 1;

  IF v_profile_id IS NULL THEN
    RAISE NOTICE 'public_test_nonprofit_admin: no profile for % — sign up first, then re-apply this migration or run the INSERT manually.', v_email;
    RETURN;
  END IF;

  UPDATE public.profiles
  SET
    user_type = 'nonprofit_admin',
    nonprofit_id = 'mind-light-test-nonprofit'
  WHERE id = v_profile_id;

  INSERT INTO public.nonprofit_team (
    nonprofit_id,
    profile_id,
    role,
    job_title,
    status,
    operator_role
  )
  VALUES (
    'mind-light-test-nonprofit',
    v_profile_id,
    'admin',
    'Organization admin',
    'active',
    'admin'
  )
  ON CONFLICT (nonprofit_id, profile_id)
  DO UPDATE SET
    role = EXCLUDED.role,
    job_title = EXCLUDED.job_title,
    status = EXCLUDED.status,
    operator_role = EXCLUDED.operator_role;
END $$;
