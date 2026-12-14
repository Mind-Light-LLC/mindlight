-- Nonprofit team graph for Phil context + Org live map:
-- * reports_to_team_member_id: optional reporting line between nonprofit_team rows
-- * nonprofit_team_peer_links: directed collaboration / handoff edges with optional domain tags

ALTER TABLE public.nonprofit_team
  ADD COLUMN IF NOT EXISTS reports_to_team_member_id uuid REFERENCES public.nonprofit_team (id) ON DELETE SET NULL;

COMMENT ON COLUMN public.nonprofit_team.reports_to_team_member_id IS
  'Optional nonprofit_team.id this member reports to (same nonprofit). Used by Org map + Phil roster context.';

ALTER TABLE public.nonprofit_team
  DROP CONSTRAINT IF EXISTS nonprofit_team_reports_to_not_self;

ALTER TABLE public.nonprofit_team
  ADD CONSTRAINT nonprofit_team_reports_to_not_self
  CHECK (
    reports_to_team_member_id IS NULL
    OR reports_to_team_member_id <> id
  );

CREATE INDEX IF NOT EXISTS nonprofit_team_reports_to_idx
  ON public.nonprofit_team (nonprofit_id, reports_to_team_member_id)
  WHERE reports_to_team_member_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.nonprofit_team_reports_to_same_org()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.reports_to_team_member_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.nonprofit_team mgr
      WHERE mgr.id = NEW.reports_to_team_member_id
        AND mgr.nonprofit_id IS NOT DISTINCT FROM NEW.nonprofit_id
    ) THEN
      RAISE EXCEPTION 'reports_to_team_member_id must reference a teammate in the same nonprofit';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS nonprofit_team_reports_to_same_org_trg ON public.nonprofit_team;

CREATE TRIGGER nonprofit_team_reports_to_same_org_trg
  BEFORE INSERT OR UPDATE OF reports_to_team_member_id, nonprofit_id
  ON public.nonprofit_team
  FOR EACH ROW
  EXECUTE FUNCTION public.nonprofit_team_reports_to_same_org();

CREATE TABLE IF NOT EXISTS public.nonprofit_team_peer_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid (),
  created_at timestamptz NOT NULL DEFAULT timezone ('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone ('utc'::text, now()),
  nonprofit_id text NOT NULL REFERENCES public.nonprofits (id) ON DELETE CASCADE,
  source_team_member_id uuid NOT NULL REFERENCES public.nonprofit_team (id) ON DELETE CASCADE,
  target_team_member_id uuid NOT NULL REFERENCES public.nonprofit_team (id) ON DELETE CASCADE,
  link_kind text NOT NULL DEFAULT 'collaborates'::text
    CONSTRAINT nonprofit_team_peer_links_kind_check
      CHECK (
        link_kind = ANY (
          ARRAY[
            'collaborates'::text,
            'coordinates_with'::text,
            'handoff'::text
          ]
        )
      ),
  focus_domains text[] NOT NULL DEFAULT '{}'::text[],
  notes text,
  CONSTRAINT nonprofit_team_peer_links_distinct CHECK (
    source_team_member_id <> target_team_member_id
  ),
  CONSTRAINT nonprofit_team_peer_links_unique_edge UNIQUE (
    nonprofit_id,
    source_team_member_id,
    target_team_member_id,
    link_kind
  )
);

COMMENT ON TABLE public.nonprofit_team_peer_links IS
  'Directed collaboration/handoff edges between nonprofit_team rows; surfaced to Phil memory + Org live map.';

CREATE INDEX IF NOT EXISTS nonprofit_team_peer_links_np_src_idx
  ON public.nonprofit_team_peer_links (nonprofit_id, source_team_member_id);

CREATE INDEX IF NOT EXISTS nonprofit_team_peer_links_np_tgt_idx
  ON public.nonprofit_team_peer_links (nonprofit_id, target_team_member_id);

CREATE OR REPLACE FUNCTION public.nonprofit_team_peer_links_same_org()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.nonprofit_team s
    WHERE s.id = NEW.source_team_member_id
      AND s.nonprofit_id = NEW.nonprofit_id
  )
  OR NOT EXISTS (
    SELECT 1
    FROM public.nonprofit_team t
    WHERE t.id = NEW.target_team_member_id
      AND t.nonprofit_id = NEW.nonprofit_id
  ) THEN
    RAISE EXCEPTION 'peer link endpoints must belong to nonprofit_id';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS nonprofit_team_peer_links_same_org_trg ON public.nonprofit_team_peer_links;

CREATE TRIGGER nonprofit_team_peer_links_same_org_trg
  BEFORE INSERT OR UPDATE OF nonprofit_id, source_team_member_id, target_team_member_id
  ON public.nonprofit_team_peer_links
  FOR EACH ROW
  EXECUTE FUNCTION public.nonprofit_team_peer_links_same_org();

DROP TRIGGER IF EXISTS nonprofit_team_peer_links_updated_at_trg ON public.nonprofit_team_peer_links;

CREATE TRIGGER nonprofit_team_peer_links_updated_at_trg
  BEFORE UPDATE ON public.nonprofit_team_peer_links
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column ();

ALTER TABLE public.nonprofit_team_peer_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "nonprofit_team_peer_links_select_team"
  ON public.nonprofit_team_peer_links
  FOR SELECT
  TO authenticated
  USING (
    nonprofit_id IN (
      SELECT nt.nonprofit_id
      FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid ()
    )
  );

CREATE POLICY "nonprofit_team_peer_links_insert_managers"
  ON public.nonprofit_team_peer_links
  FOR INSERT
  TO authenticated
  WITH CHECK (
    nonprofit_id IN (
      SELECT nt.nonprofit_id
      FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid ()
        AND public.nonprofit_team_role_tier (nt.role) <= 1
    )
  );

CREATE POLICY "nonprofit_team_peer_links_update_managers"
  ON public.nonprofit_team_peer_links
  FOR UPDATE
  TO authenticated
  USING (
    nonprofit_id IN (
      SELECT nt.nonprofit_id
      FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid ()
        AND public.nonprofit_team_role_tier (nt.role) <= 1
    )
  )
  WITH CHECK (
    nonprofit_id IN (
      SELECT nt.nonprofit_id
      FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid ()
        AND public.nonprofit_team_role_tier (nt.role) <= 1
    )
  );

CREATE POLICY "nonprofit_team_peer_links_delete_managers"
  ON public.nonprofit_team_peer_links
  FOR DELETE
  TO authenticated
  USING (
    nonprofit_id IN (
      SELECT nt.nonprofit_id
      FROM public.nonprofit_team nt
      WHERE nt.profile_id = auth.uid ()
        AND public.nonprofit_team_role_tier (nt.role) <= 1
    )
  );

-- Keep nonprofit_team_view aligned with nonprofit_team columns consumed by the app + Supabase types.
-- New columns must be appended after existing view columns: REPLACE cannot reorder or rename ordinals (SQLSTATE 42P16).
CREATE OR REPLACE VIEW "public"."nonprofit_team_view" WITH ("security_invoker"='true') AS
SELECT nt.id,
  nt.nonprofit_id,
  nt.profile_id,
  nt.role,
  nt.job_title,
  nt.department,
  nt.bio,
  nt.phone,
  nt.linkedin_url,
  nt.is_public,
  nt.order_index,
  nt.status,
  nt.joined_at,
  p.full_name,
  p.avatar_url,
  p.username,
  nt.reports_to_team_member_id
FROM "public"."nonprofit_team" nt
LEFT JOIN "public"."profiles" p ON nt.profile_id = p.id;
