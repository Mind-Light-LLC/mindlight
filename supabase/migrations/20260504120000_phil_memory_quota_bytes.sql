-- Phil agentic memory byte quotas (tier base + optional org add-on).
-- Keep phil_memory_base_quota_from_plan() byte values aligned with src/config/tier-limits.manifest.json limits.*.philMemory.maxBytes.

ALTER TABLE public.nonprofits
ADD COLUMN IF NOT EXISTS phil_memory_addon_bytes bigint NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.nonprofits.phil_memory_addon_bytes IS 'Additional Phil memory quota bytes purchased or granted beyond plan base; summed with tier base in phil_memory_resolve_quota_bytes().';

ALTER TABLE public.phil_memory_entries
ADD COLUMN IF NOT EXISTS content_bytes bigint NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.phil_memory_entries.content_bytes IS 'UTF-8 byte weight of content + structured_payload JSON text; maintained by trigger for quota accounting.';

UPDATE public.phil_memory_entries
SET
  content_bytes = octet_length(coalesce(content, ''))
    + octet_length(coalesce(structured_payload::text, '{}'));

CREATE OR REPLACE FUNCTION public.phil_memory_base_quota_from_plan(plan_type text)
RETURNS bigint
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT CASE lower(trim(coalesce(plan_type, '')))
    WHEN 'pro' THEN 8388608::bigint -- 8 MiB — sync manifest limits.free/pro philMemory
    WHEN 'verified' THEN 67108864::bigint -- 64 MiB
    WHEN 'verified_partner' THEN 67108864::bigint
    WHEN 'os' THEN 67108864::bigint
    WHEN 'enterprise' THEN 67108864::bigint
    WHEN 'discovery' THEN 1048576::bigint -- 1 MiB (alias → free)
    ELSE 1048576::bigint -- free default
  END;
$$;

CREATE OR REPLACE FUNCTION public.phil_memory_resolve_quota_bytes(p_nonprofit_id text)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (
      SELECT public.phil_memory_base_quota_from_plan(n.plan_type) + coalesce(n.phil_memory_addon_bytes, 0)::bigint
      FROM public.nonprofits n
      WHERE n.id = p_nonprofit_id
    ),
    1048576::bigint
  );
$$;

CREATE OR REPLACE FUNCTION public.phil_memory_entries_count_toward_quota(p_status text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT coalesce(p_status, '') IN ('candidate', 'active', 'approved');
$$;

CREATE OR REPLACE FUNCTION public.phil_memory_entries_set_content_bytes()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  payload_txt text;
BEGIN
  payload_txt := coalesce(NEW.structured_payload::text, '{}');
  NEW.content_bytes :=
    octet_length(coalesce(NEW.content, ''))::bigint + octet_length(payload_txt)::bigint;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_phil_memory_entries_content_bytes ON public.phil_memory_entries;

CREATE TRIGGER trg_phil_memory_entries_content_bytes
BEFORE INSERT OR UPDATE OF content, structured_payload ON public.phil_memory_entries
FOR EACH ROW
EXECUTE FUNCTION public.phil_memory_entries_set_content_bytes();

CREATE OR REPLACE FUNCTION public.phil_memory_entries_enforce_quota()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  usage bigint;
  quota bigint;
  old_counts boolean;
  new_counts boolean;
  old_b bigint;
  new_b bigint;
BEGIN
  quota := public.phil_memory_resolve_quota_bytes(NEW.nonprofit_id);

  SELECT coalesce(sum(content_bytes), 0)::bigint INTO usage
  FROM public.phil_memory_entries
  WHERE nonprofit_id = NEW.nonprofit_id
    AND public.phil_memory_entries_count_toward_quota(status);

  old_counts := TG_OP = 'UPDATE'
    AND public.phil_memory_entries_count_toward_quota(OLD.status);
  new_counts := public.phil_memory_entries_count_toward_quota(NEW.status);

  old_b := CASE WHEN old_counts THEN OLD.content_bytes ELSE 0 END;
  new_b := CASE WHEN new_counts THEN NEW.content_bytes ELSE 0 END;

  IF TG_OP = 'INSERT' THEN
    IF usage + new_b > quota THEN
      RAISE EXCEPTION 'memory_quota_exceeded'
        USING ERRCODE = '23514',
          HINT = 'phil_memory_quota',
          DETAIL = format('usage=%s incoming=%s quota=%s', usage, new_b, quota);
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF (usage - old_b + new_b) > quota THEN
      RAISE EXCEPTION 'memory_quota_exceeded'
        USING ERRCODE = '23514',
          HINT = 'phil_memory_quota',
          DETAIL = format('usage=%s delta=%s quota=%s', usage, new_b - old_b, quota);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_phil_memory_entries_enforce_quota ON public.phil_memory_entries;

CREATE TRIGGER trg_phil_memory_entries_enforce_quota
BEFORE INSERT OR UPDATE OF content, structured_payload, status ON public.phil_memory_entries
FOR EACH ROW
EXECUTE FUNCTION public.phil_memory_entries_enforce_quota();

-- Aggregate quota read for UI / Edge (caller must enforce org authorization).
CREATE OR REPLACE FUNCTION public.phil_memory_quota_status(p_nonprofit_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  usage bigint;
  quota bigint;
  bc bigint;
  ba bigint;
  bap bigint;
BEGIN
  SELECT coalesce(sum(content_bytes), 0)::bigint INTO usage
  FROM public.phil_memory_entries
  WHERE nonprofit_id = p_nonprofit_id
    AND public.phil_memory_entries_count_toward_quota(status);

  SELECT coalesce(sum(content_bytes), 0)::bigint INTO bc
  FROM public.phil_memory_entries
  WHERE nonprofit_id = p_nonprofit_id AND status = 'candidate';

  SELECT coalesce(sum(content_bytes), 0)::bigint INTO ba
  FROM public.phil_memory_entries
  WHERE nonprofit_id = p_nonprofit_id AND status = 'active';

  SELECT coalesce(sum(content_bytes), 0)::bigint INTO bap
  FROM public.phil_memory_entries
  WHERE nonprofit_id = p_nonprofit_id AND status = 'approved';

  quota := public.phil_memory_resolve_quota_bytes(p_nonprofit_id);

  RETURN jsonb_build_object(
    'usage_bytes', usage,
    'quota_bytes', quota,
    'remaining_bytes', greatest(0::bigint, quota - usage),
    'percent_used', CASE
      WHEN quota <= 0 THEN 0::numeric
      ELSE round((100.0 * usage::numeric / quota::numeric)::numeric, 2)
    END,
    'breakdown', jsonb_build_object(
      'candidate_bytes', bc,
      'active_bytes', ba,
      'approved_bytes', bap
    )
  );
END;
$$;

COMMENT ON FUNCTION public.phil_memory_quota_status(text) IS 'Returns Phil memory usage vs tier+addon quota for a nonprofit; Edge gates by membership before calling.';

GRANT EXECUTE ON FUNCTION public.phil_memory_quota_status(text) TO service_role;
