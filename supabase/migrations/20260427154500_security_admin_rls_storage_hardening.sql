-- Security hardening: remove metadata-driven admin assignment, tighten profile/donation
-- reads, and scope public storage bucket mutations by org capability.

-- 1) New users must never receive privileged roles from user-controlled metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url, phone, role, user_type)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture', ''),
    NEW.raw_user_meta_data->>'phone',
    'community',
    'donor'
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = CASE
      WHEN profiles.full_name IS NULL OR profiles.full_name = '' THEN EXCLUDED.full_name
      ELSE profiles.full_name
    END,
    avatar_url = CASE
      WHEN profiles.avatar_url IS NULL OR profiles.avatar_url = '' THEN EXCLUDED.avatar_url
      ELSE profiles.avatar_url
    END,
    phone = COALESCE(profiles.phone, EXCLUDED.phone);

  PERFORM public.resolve_user_identity(NEW.id);
  RETURN NEW;
END;
$$;

-- Public account creation must create a donor by default. First nonprofit admin
-- assignment should happen only through the server-side claim/provision/invitation flow.
CREATE OR REPLACE FUNCTION public.resolve_user_identity(target_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  result jsonb;
  current_user_type text;
  current_role text;
  admin_np_id text;
  team_np_id text;
  vol_np_id text;
  resolved_type text := 'donor';
  resolved_np_id text := NULL;
BEGIN
  SELECT user_type, role INTO current_user_type, current_role
  FROM public.profiles
  WHERE id = target_user_id;

  IF current_user_type = 'platform_admin' OR current_role = 'admin' THEN
    resolved_type := 'platform_admin';
  ELSE
    SELECT nonprofit_id INTO admin_np_id
    FROM public.nonprofit_admins
    WHERE user_id = target_user_id AND status = 'active'
    LIMIT 1;

    IF admin_np_id IS NOT NULL THEN
      resolved_type := 'nonprofit_admin';
      resolved_np_id := admin_np_id;
    ELSE
      SELECT nonprofit_id INTO team_np_id
      FROM public.nonprofit_team
      WHERE profile_id = target_user_id AND status = 'active'
      LIMIT 1;

      IF team_np_id IS NOT NULL THEN
        resolved_type := 'nonprofit_admin';
        resolved_np_id := team_np_id;
      ELSE
        SELECT nonprofit_id INTO vol_np_id
        FROM public.nonprofit_volunteers
        WHERE user_id = target_user_id AND status = 'active'
        LIMIT 1;

        IF vol_np_id IS NOT NULL THEN
          resolved_type := 'volunteer';
          resolved_np_id := vol_np_id;
        END IF;
      END IF;
    END IF;
  END IF;

  UPDATE public.profiles
  SET
    user_type = resolved_type,
    nonprofit_id = resolved_np_id,
    updated_at = now()
  WHERE id = target_user_id;

  IF resolved_type = 'donor' THEN
    INSERT INTO public.donor_profiles (user_id)
    VALUES (target_user_id)
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  result := jsonb_build_object('user_type', resolved_type, 'nonprofit_id', resolved_np_id);
  RETURN result;
END;
$$;

-- 2) Profiles contain email/phone/DOB/payment-adjacent data and must not be
-- globally readable. Public display should use explicit safe views.
DROP POLICY IF EXISTS "Profiles are readable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Public profile data is viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Anyone can view profile for test team" ON public.profiles;
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Platform admins can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Team members can read teammate profiles" ON public.profiles;

CREATE POLICY "Users can read own profile"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

CREATE POLICY "Platform admins can read profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Team members can read teammate profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.is_teammate(id));

-- 3) Donation rows include donor identity and Stripe identifiers. Do not make
-- them public; donors and authorized nonprofit finance users can read scoped rows.
DROP POLICY IF EXISTS "Public can view donations" ON public.donations;
DROP POLICY IF EXISTS "Donors can view own donations" ON public.donations;
DROP POLICY IF EXISTS "Platform admins can view donations" ON public.donations;

CREATE POLICY "Donors can view own donations"
  ON public.donations
  FOR SELECT
  TO authenticated
  USING (profile_id = auth.uid() OR donor_id = auth.uid());

CREATE POLICY "Platform admins can view donations"
  ON public.donations
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Direct browser inserts are not part of the trusted Stripe path. Donation
-- creation should happen through Stripe/Edge/webhook service-role flows.
DROP POLICY IF EXISTS "Anyone can create donations" ON public.donations;

-- 4) Storage mutation must be scoped by org capability. Public buckets may still
-- serve object URLs, but broad listing/update/delete is removed.
CREATE OR REPLACE FUNCTION public.storage_object_nonprofit_id(object_name text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
  SELECT CASE
    WHEN (storage.foldername(object_name))[1] = 'chat-assets'
      THEN (storage.foldername(object_name))[2]
    ELSE (storage.foldername(object_name))[1]
  END;
$$;

CREATE OR REPLACE FUNCTION public.can_manage_storage_for_nonprofit(target_nonprofit_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  IF public.is_admin() THEN
    RETURN true;
  END IF;

  RETURN public.user_has_capability(target_nonprofit_id, 'feature:document_storage')
    OR public.user_has_capability(target_nonprofit_id, 'feature:knowledge_base')
    OR public.user_has_capability(target_nonprofit_id, 'feature:grant_management');
END;
$$;

DROP POLICY IF EXISTS "Anyone can delete nonprofit-assets." ON storage.objects;
DROP POLICY IF EXISTS "Anyone can insert nonprofit-assets." ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update nonprofit-assets." ON storage.objects;
DROP POLICY IF EXISTS "Anyone can select nonprofit-assets." ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete their avatar." ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update their avatar." ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload an avatar." ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own avatar." ON storage.objects;
DROP POLICY IF EXISTS "Avatar images are publicly accessible." ON storage.objects;
DROP POLICY IF EXISTS "Public can read nonprofit assets by URL" ON storage.objects;
DROP POLICY IF EXISTS "Public can read avatar objects" ON storage.objects;
DROP POLICY IF EXISTS "Org document managers can insert nonprofit assets" ON storage.objects;
DROP POLICY IF EXISTS "Org document managers can update nonprofit assets" ON storage.objects;
DROP POLICY IF EXISTS "Org document managers can delete nonprofit assets" ON storage.objects;
DROP POLICY IF EXISTS "Users can insert own avatar objects" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own avatar objects" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own avatar objects" ON storage.objects;

CREATE POLICY "Org document managers can insert nonprofit assets"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'nonprofit-assets'
    AND public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
  );

CREATE POLICY "Org document managers can update nonprofit assets"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'nonprofit-assets'
    AND public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
  )
  WITH CHECK (
    bucket_id = 'nonprofit-assets'
    AND public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
  );

CREATE POLICY "Org document managers can delete nonprofit assets"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'nonprofit-assets'
    AND public.can_manage_storage_for_nonprofit(public.storage_object_nonprofit_id(name))
  );

CREATE POLICY "Users can insert own avatar objects"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      name LIKE (auth.uid()::text || '-%')
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

CREATE POLICY "Users can update own avatar objects"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      name LIKE (auth.uid()::text || '-%')
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      name LIKE (auth.uid()::text || '-%')
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

CREATE POLICY "Users can delete own avatar objects"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      name LIKE (auth.uid()::text || '-%')
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );
