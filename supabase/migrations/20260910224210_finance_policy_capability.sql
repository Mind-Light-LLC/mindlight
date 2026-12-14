-- Expose actual finance policy authority without changing the canonical policy
-- snapshot or hash. The writer independently enforces the same actor predicate.
BEGIN;

CREATE OR REPLACE FUNCTION public.get_finance_approval_policy(p_nonprofit_id text,p_entity_type text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_policy jsonb; v_can_manage boolean:=false;
BEGIN
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,false);
  v_policy:=_internal.finance_approval_policy(p_nonprofit_id,p_entity_type);
  BEGIN
    PERFORM _internal.finance_approval_actor(p_nonprofit_id,true);
    v_can_manage:=true;
  EXCEPTION WHEN insufficient_privilege THEN
    v_can_manage:=false;
  END;
  RETURN v_policy||jsonb_build_object('can_manage_policy',v_can_manage);
END $$;

REVOKE ALL ON FUNCTION public.get_finance_approval_policy(text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.get_finance_approval_policy(text,text) TO authenticated;

COMMIT;
