-- Immutable, scoped source snapshots and human decisions replace browser-only report history.
BEGIN;

DO $$ BEGIN
  IF to_regprocedure('_internal.finance_approval_actor(text,boolean)') IS NULL OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='financial_transactions' AND column_name='currency'
  ) THEN RAISE EXCEPTION 'Apply finance approval authority and record currency migrations first.' USING ERRCODE='55000'; END IF;
END $$;

CREATE TABLE public.finance_board_pack_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nonprofit_id text NOT NULL REFERENCES public.nonprofits(id),
  pack_id uuid NOT NULL, revision integer NOT NULL CHECK (revision>0), request_id uuid NOT NULL,
  request_hash text NOT NULL CHECK (request_hash~'^[a-f0-9]{64}$'),
  period_start date NOT NULL, period_end date NOT NULL CHECK (period_end>=period_start),
  title text NOT NULL CHECK (octet_length(title) BETWEEN 1 AND 160),
  narrative text NOT NULL CHECK (octet_length(narrative)<=65536),
  declared_origin text NOT NULL CHECK (declared_origin IN ('human','ai_assisted')), origin_reference text,
  source_snapshot jsonb NOT NULL CHECK (jsonb_typeof(source_snapshot)='object'),
  source_hash text NOT NULL CHECK (source_hash~'^[a-f0-9]{64}$'),
  content_hash text NOT NULL CHECK (content_hash~'^[a-f0-9]{64}$'),
  source_captured_at timestamptz NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(nonprofit_id,pack_id,id), UNIQUE(nonprofit_id,pack_id,revision), UNIQUE(nonprofit_id,request_id)
);
CREATE TABLE public.finance_board_pack_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), nonprofit_id text NOT NULL, pack_id uuid NOT NULL, revision_id uuid NOT NULL,
  request_id uuid NOT NULL, request_hash text NOT NULL CHECK (request_hash~'^[a-f0-9]{64}$'),
  event text NOT NULL CHECK (event IN ('draft_saved','approved','export_requested')), export_format text,
  content_hash text NOT NULL, source_hash text NOT NULL, source_checked_at timestamptz NOT NULL,
  actor_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY(nonprofit_id,pack_id,revision_id) REFERENCES public.finance_board_pack_revisions(nonprofit_id,pack_id,id),
  UNIQUE(nonprofit_id,request_id),
  CHECK ((event='export_requested' AND export_format IN ('txt','pdf','docx') AND export_format IS NOT NULL)
    OR (event<>'export_requested' AND export_format IS NULL))
);
CREATE INDEX finance_board_pack_event_trail ON public.finance_board_pack_events(nonprofit_id,pack_id,created_at DESC,id DESC);
ALTER TABLE public.finance_board_pack_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_board_pack_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_board_pack_revisions,public.finance_board_pack_events FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.guard_finance_board_pack_history() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN RAISE EXCEPTION 'Finance board report history is immutable.' USING ERRCODE='42501'; END $$;
CREATE TRIGGER finance_board_revision_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON public.finance_board_pack_revisions
  FOR EACH STATEMENT EXECUTE FUNCTION public.guard_finance_board_pack_history();
CREATE TRIGGER finance_board_event_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON public.finance_board_pack_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.guard_finance_board_pack_history();

CREATE FUNCTION _internal.finance_board_pack_source(p_nonprofit_id text,p_start date,p_end date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET TimeZone='UTC' AS $$
DECLARE v_snapshot jsonb;
BEGIN
  IF p_start IS NULL OR p_end IS NULL OR NOT isfinite(p_start) OR NOT isfinite(p_end) OR p_end<p_start OR p_end-p_start>3660 THEN
    RAISE EXCEPTION 'Choose a finite report period of at most ten years.' USING ERRCODE='22023';
  END IF;
  WITH ledger AS MATERIALIZED (
    SELECT t.id,t.transaction_date,t.transaction_type,t.amount,t.currency,t.status,t.source,t.external_id,t.connector_id,
      t.source_updated_at,t.updated_at,t.reconciled_at,t.fund_type,t.function_type,t.is_noncash,t.is_agency_transaction,t.program_id
    FROM public.financial_transactions t WHERE t.nonprofit_id=p_nonprofit_id AND t.transaction_date BETWEEN p_start AND p_end
    ORDER BY t.transaction_date,t.id LIMIT 10001
  ), gifts AS MATERIALIZED (
    SELECT d.id,d.created_at,d.received_date,d.amount,d.currency,d.status,d.source,d.external_id,d.connector_id,
      d.source_updated_at,d.is_noncash,d.is_agency_transaction,d.program_id,d.fund_id FROM public.donations d WHERE d.nonprofit_id=p_nonprofit_id
      AND coalesce(d.received_date,(d.created_at AT TIME ZONE 'UTC')::date) BETWEEN p_start AND p_end
    ORDER BY coalesce(d.received_date,(d.created_at AT TIME ZONE 'UTC')::date),d.id LIMIT 10001
  ), ledger_rows AS (
    SELECT t.id,t.transaction_date,jsonb_build_object(
      'id',t.id,'date',t.transaction_date,'transaction_type',t.transaction_type,'amount_major',t.amount::text,'currency',t.currency,
      'status',t.status,'source',t.source,'external_id',t.external_id,'connector_id',t.connector_id,
      'source_updated_at',t.source_updated_at,'updated_at',t.updated_at,'reconciled_at',t.reconciled_at,
      'fund_type',t.fund_type,'function_type',t.function_type,'is_noncash',t.is_noncash,'is_agency_transaction',t.is_agency_transaction,
      'program_id',t.program_id,'program_reference_valid',t.program_id IS NULL OR p.id IS NOT NULL,
      'program',CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('id',p.id,'name',CASE WHEN p.confidential IS false THEN p.name END,'status',p.status,'confidential',p.confidential) END
    ) AS row_data FROM ledger t LEFT JOIN public.nonprofit_programs p ON p.id=t.program_id AND p.nonprofit_id=p_nonprofit_id
  ), gift_rows AS (
    SELECT d.id,coalesce(d.received_date,(d.created_at AT TIME ZONE 'UTC')::date) AS received_on,jsonb_build_object(
      'id',d.id,'date',coalesce(d.received_date,(d.created_at AT TIME ZONE 'UTC')::date),'date_basis',CASE WHEN d.received_date IS NULL THEN 'created_at_utc' ELSE 'received_date' END,
      'amount_major',d.amount::text,'currency',d.currency,'status',d.status,'source',d.source,'external_id',d.external_id,
      'connector_id',d.connector_id,'source_updated_at',d.source_updated_at,'is_noncash',d.is_noncash,'is_agency_transaction',d.is_agency_transaction,
      'program_id',d.program_id,'program_reference_valid',d.program_id IS NULL OR p.id IS NOT NULL,
      'program',CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('id',p.id,'name',CASE WHEN p.confidential IS false THEN p.name END,'status',p.status,'confidential',p.confidential) END,
      'fund_id',d.fund_id,'fund_reference_valid',d.fund_id IS NULL OR f.id IS NOT NULL,
      'fund',CASE WHEN f.id IS NOT NULL THEN jsonb_build_object('id',f.id,'name',f.name,'type',f.type,'net_asset_class',f.net_asset_class,
        'restriction_type',f.restriction_type,'is_board_designated',f.is_board_designated,'is_agency_fund',f.is_agency_fund,'status',f.status) END
    ) AS row_data FROM gifts d LEFT JOIN public.nonprofit_programs p ON p.id=d.program_id AND p.nonprofit_id=p_nonprofit_id
    LEFT JOIN public.nonprofit_funds f ON f.id=d.fund_id AND f.nonprofit_id=p_nonprofit_id
  ) SELECT jsonb_build_object('contract_version','finance-board-sources-v1','nonprofit_id',p_nonprofit_id,'period_start',p_start,'period_end',p_end,
    'amount_unit','major','headline_status','withheld','reconciliation_status','unverified','source_boundary','persisted_records',
    'ledger',coalesce((SELECT jsonb_agg(row_data ORDER BY transaction_date,id) FROM ledger_rows),'[]'::jsonb),
    'donations',coalesce((SELECT jsonb_agg(row_data ORDER BY received_on,id) FROM gift_rows),'[]'::jsonb)) INTO v_snapshot;
  IF jsonb_array_length(v_snapshot->'ledger')>10000 OR jsonb_array_length(v_snapshot->'donations')>10000 OR octet_length(v_snapshot::text)>16777216 THEN
    RAISE EXCEPTION 'Report source capacity exceeded; choose a narrower period. No snapshot was saved.' USING ERRCODE='54000';
  END IF;
  RETURN jsonb_build_object('snapshot',v_snapshot,'source_hash',encode(extensions.digest(v_snapshot::text,'sha256'),'hex'),'captured_at',clock_timestamp());
END $$;

CREATE FUNCTION public.get_finance_board_pack_source(p_nonprofit_id text,p_start date,p_end date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,true);
  RETURN _internal.finance_board_pack_source(p_nonprofit_id,p_start,p_end);
END $$;

CREATE FUNCTION public.save_finance_board_pack_revision(p_nonprofit_id text,p_pack_id uuid,p_request_id uuid,p_expected_revision integer,
  p_expected_source_hash text,p_start date,p_end date,p_title text,p_narrative text,p_origin text DEFAULT 'human',p_origin_reference text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET TimeZone='UTC' SET lock_timeout='5s' AS $$
DECLARE
  v_actor uuid; v_request_hash text; v_source jsonb; v_content_hash text; v_latest integer;
  v_title text:=btrim(p_title); v_reference text:=nullif(btrim(p_origin_reference),'');
  v_revision public.finance_board_pack_revisions; v_event public.finance_board_pack_events;
BEGIN
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF p_pack_id IS NULL OR p_request_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<0 OR p_expected_revision=2147483647
    OR p_expected_source_hash IS NULL OR p_expected_source_hash!~'^[a-f0-9]{64}$'
    OR v_title IS NULL OR v_title~'^[[:space:]]*$' OR octet_length(v_title) NOT BETWEEN 1 AND 160 OR p_narrative IS NULL OR octet_length(p_narrative)>65536
    OR p_origin IS NULL OR p_origin NOT IN ('human','ai_assisted') OR octet_length(v_reference)>500 OR (p_origin='ai_assisted' AND v_reference IS NULL) THEN
    RAISE EXCEPTION 'Invalid report identity, revision, narrative or declared origin.' USING ERRCODE='22023';
  END IF;
  v_request_hash:=encode(extensions.digest(jsonb_build_array('save-v1',p_pack_id,p_expected_revision,p_expected_source_hash,p_start,p_end,v_title,p_narrative,p_origin,v_reference)::text,'sha256'),'hex');
  PERFORM pg_advisory_xact_lock(hashtextextended('finance-board-request:'||jsonb_build_array(p_nonprofit_id,p_request_id)::text,0));
  PERFORM pg_advisory_xact_lock(hashtextextended('finance-board-pack:'||jsonb_build_array(p_nonprofit_id,p_pack_id)::text,0));
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  SELECT * INTO v_revision FROM public.finance_board_pack_revisions WHERE nonprofit_id=p_nonprofit_id AND request_id=p_request_id;
  IF FOUND THEN
    IF v_revision.request_hash<>v_request_hash OR v_revision.created_by<>v_actor THEN
      RAISE EXCEPTION 'Report save request was reused with a different actor or input.' USING ERRCODE='40001';
    END IF;
    SELECT * INTO v_event FROM public.finance_board_pack_events WHERE nonprofit_id=p_nonprofit_id AND request_id=p_request_id;
    RETURN jsonb_build_object('revision',to_jsonb(v_revision)-'request_hash','event',to_jsonb(v_event)-'request_hash','replayed',true);
  END IF;
  IF EXISTS (SELECT 1 FROM public.finance_board_pack_events WHERE nonprofit_id=p_nonprofit_id AND request_id=p_request_id) THEN
    RAISE EXCEPTION 'This report request already identifies a different event.' USING ERRCODE='40001';
  END IF;
  SELECT coalesce(max(revision),0) INTO v_latest FROM public.finance_board_pack_revisions WHERE nonprofit_id=p_nonprofit_id AND pack_id=p_pack_id;
  IF v_latest<>p_expected_revision THEN RAISE EXCEPTION 'The report has a newer revision. Reload before saving.' USING ERRCODE='40001'; END IF;
  v_source:=_internal.finance_board_pack_source(p_nonprofit_id,p_start,p_end);
  IF v_source->>'source_hash'<>p_expected_source_hash THEN RAISE EXCEPTION 'Report source records changed. Review a fresh capture.' USING ERRCODE='40001'; END IF;
  v_content_hash:=encode(extensions.digest(jsonb_build_array('finance-board-content-v1',p_nonprofit_id,p_pack_id,v_source->>'source_hash',v_title,p_narrative,p_origin,v_reference)::text,'sha256'),'hex');
  INSERT INTO public.finance_board_pack_revisions(nonprofit_id,pack_id,revision,request_id,request_hash,period_start,period_end,title,narrative,
    declared_origin,origin_reference,source_snapshot,source_hash,content_hash,source_captured_at,created_by)
  VALUES(p_nonprofit_id,p_pack_id,v_latest+1,p_request_id,v_request_hash,p_start,p_end,v_title,p_narrative,p_origin,v_reference,
    v_source->'snapshot',v_source->>'source_hash',v_content_hash,(v_source->>'captured_at')::timestamptz,v_actor) RETURNING * INTO v_revision;
  INSERT INTO public.finance_board_pack_events(nonprofit_id,pack_id,revision_id,request_id,request_hash,event,content_hash,source_hash,source_checked_at,actor_id)
  VALUES(p_nonprofit_id,p_pack_id,v_revision.id,p_request_id,v_request_hash,'draft_saved',v_content_hash,v_revision.source_hash,v_revision.source_captured_at,v_actor) RETURNING * INTO v_event;
  RETURN jsonb_build_object('revision',to_jsonb(v_revision)-'request_hash','event',to_jsonb(v_event)-'request_hash','replayed',false);
END $$;

CREATE FUNCTION public.get_finance_board_pack(p_nonprofit_id text,p_pack_id uuid,p_revision_id uuid DEFAULT NULL,
  p_before_event_at timestamptz DEFAULT NULL,p_before_event_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET TimeZone='UTC' SET lock_timeout='5s' AS $$
DECLARE v_revision public.finance_board_pack_revisions; v_source jsonb; v_check jsonb; v_page jsonb; v_more boolean; v_latest integer; v_approved boolean;
BEGIN
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,true);
  IF p_pack_id IS NULL OR (p_before_event_at IS NULL)<>(p_before_event_id IS NULL) OR NOT isfinite(p_before_event_at) THEN
    RAISE EXCEPTION 'Invalid report identity or trail cursor.' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock_shared(hashtextextended('finance-board-pack:'||jsonb_build_array(p_nonprofit_id,p_pack_id)::text,0));
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,true);
  SELECT * INTO v_revision FROM public.finance_board_pack_revisions WHERE nonprofit_id=p_nonprofit_id AND pack_id=p_pack_id
    AND (p_revision_id IS NULL OR id=p_revision_id) ORDER BY revision DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Report revision was not found in this organization.' USING ERRCODE='P0002'; END IF;
  SELECT max(revision) INTO v_latest FROM public.finance_board_pack_revisions WHERE nonprofit_id=p_nonprofit_id AND pack_id=p_pack_id;
  BEGIN
    v_source:=_internal.finance_board_pack_source(p_nonprofit_id,v_revision.period_start,v_revision.period_end);
    v_check:=jsonb_build_object('status',CASE WHEN v_source->>'source_hash'=v_revision.source_hash THEN 'matched' ELSE 'changed' END,
      'source_hash',v_source->>'source_hash','checked_at',v_source->'captured_at');
  EXCEPTION WHEN program_limit_exceeded THEN
    v_check:=jsonb_build_object('status','unavailable','reason','source_capacity_exceeded','checked_at',clock_timestamp());
  END;
  SELECT coalesce(jsonb_agg(to_jsonb(e)-'request_hash' ORDER BY e.created_at DESC,e.id DESC),'[]'::jsonb) INTO v_page FROM (
    SELECT * FROM public.finance_board_pack_events WHERE nonprofit_id=p_nonprofit_id AND pack_id=p_pack_id
      AND (p_before_event_at IS NULL OR (created_at,id)<(p_before_event_at,p_before_event_id)) ORDER BY created_at DESC,id DESC LIMIT 101
  ) e;
  v_more:=jsonb_array_length(v_page)>100;
  IF v_more THEN v_page:=v_page-100; END IF;
  SELECT EXISTS(SELECT 1 FROM public.finance_board_pack_events WHERE nonprofit_id=p_nonprofit_id AND revision_id=v_revision.id AND event='approved') INTO v_approved;
  RETURN jsonb_build_object('revision',to_jsonb(v_revision)-'request_hash','is_latest',v_latest=v_revision.revision,'source_check',v_check,
    'has_snapshot_approval',v_approved,'can_export',v_latest=v_revision.revision AND v_check->>'status'='matched' AND v_approved,
    'trail',v_page,'has_more_events',v_more,'next_event_cursor',CASE WHEN v_more THEN jsonb_build_object('at',v_page->99->'created_at','id',v_page->99->'id') END);
END $$;

CREATE FUNCTION public.list_finance_board_packs(p_nonprofit_id text,p_before_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET TimeZone='UTC' AS $$
DECLARE v_page jsonb; v_more boolean;
BEGIN
  PERFORM _internal.finance_approval_actor(p_nonprofit_id,true);
  IF (p_before_at IS NULL)<>(p_before_id IS NULL) OR NOT isfinite(p_before_at) THEN
    RAISE EXCEPTION 'Invalid report list cursor.' USING ERRCODE='22023';
  END IF;
  WITH latest AS (
    SELECT DISTINCT ON (pack_id) id,pack_id,revision,period_start,period_end,title,declared_origin,created_by,created_at,source_captured_at,content_hash
    FROM public.finance_board_pack_revisions WHERE nonprofit_id=p_nonprofit_id ORDER BY pack_id,revision DESC
  ), page AS (
    SELECT * FROM latest WHERE p_before_at IS NULL OR (created_at,id)<(p_before_at,p_before_id) ORDER BY created_at DESC,id DESC LIMIT 21
  ) SELECT coalesce(jsonb_agg(to_jsonb(page) ORDER BY created_at DESC,id DESC),'[]'::jsonb) INTO v_page FROM page;
  v_more:=jsonb_array_length(v_page)>20;
  IF v_more THEN v_page:=v_page-20; END IF;
  RETURN jsonb_build_object('nonprofit_id',p_nonprofit_id,'revisions',v_page,'has_more',v_more,
    'next_cursor',CASE WHEN v_more THEN jsonb_build_object('at',v_page->19->'created_at','id',v_page->19->'id') END);
END $$;

CREATE FUNCTION public.record_finance_board_pack_event(p_nonprofit_id text,p_pack_id uuid,p_revision_id uuid,p_request_id uuid,
  p_event text,p_expected_content_hash text,p_export_format text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET TimeZone='UTC' SET lock_timeout='5s' AS $$
DECLARE v_actor uuid; v_request_hash text; v_latest integer; v_source jsonb; v_revision public.finance_board_pack_revisions; v_event public.finance_board_pack_events;
BEGIN
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  IF p_pack_id IS NULL OR p_revision_id IS NULL OR p_request_id IS NULL OR p_event IS NULL OR p_event NOT IN ('approved','export_requested')
    OR p_expected_content_hash IS NULL OR p_expected_content_hash!~'^[a-f0-9]{64}$'
    OR (p_event='approved' AND p_export_format IS NOT NULL)
    OR (p_event='export_requested' AND (p_export_format IS NULL OR p_export_format NOT IN ('txt','pdf','docx'))) THEN
    RAISE EXCEPTION 'Invalid report event, content hash or export format.' USING ERRCODE='22023';
  END IF;
  v_request_hash:=encode(extensions.digest(jsonb_build_array('event-v1',p_pack_id,p_revision_id,p_event,p_expected_content_hash,p_export_format)::text,'sha256'),'hex');
  PERFORM pg_advisory_xact_lock(hashtextextended('finance-board-request:'||jsonb_build_array(p_nonprofit_id,p_request_id)::text,0));
  PERFORM pg_advisory_xact_lock(hashtextextended('finance-board-pack:'||jsonb_build_array(p_nonprofit_id,p_pack_id)::text,0));
  v_actor:=_internal.finance_approval_actor(p_nonprofit_id,true);
  SELECT * INTO v_event FROM public.finance_board_pack_events WHERE nonprofit_id=p_nonprofit_id AND request_id=p_request_id;
  IF FOUND THEN
    IF v_event.request_hash<>v_request_hash OR v_event.actor_id<>v_actor THEN
      RAISE EXCEPTION 'Report event request was reused with a different actor or input.' USING ERRCODE='40001';
    END IF;
    SELECT * INTO v_revision FROM public.finance_board_pack_revisions WHERE nonprofit_id=p_nonprofit_id AND id=v_event.revision_id;
    RETURN jsonb_build_object('revision',to_jsonb(v_revision)-'request_hash','event',to_jsonb(v_event)-'request_hash','replayed',true);
  END IF;
  SELECT * INTO v_revision FROM public.finance_board_pack_revisions WHERE nonprofit_id=p_nonprofit_id AND pack_id=p_pack_id AND id=p_revision_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Report revision was not found in this organization.' USING ERRCODE='P0002'; END IF;
  SELECT max(revision) INTO v_latest FROM public.finance_board_pack_revisions WHERE nonprofit_id=p_nonprofit_id AND pack_id=p_pack_id;
  IF v_revision.revision<>v_latest OR v_revision.content_hash<>p_expected_content_hash THEN
    RAISE EXCEPTION 'Review the latest exact report revision before deciding.' USING ERRCODE='40001';
  END IF;
  v_source:=_internal.finance_board_pack_source(p_nonprofit_id,v_revision.period_start,v_revision.period_end);
  IF v_source->>'source_hash'<>v_revision.source_hash THEN RAISE EXCEPTION 'Source records changed since this report was saved.' USING ERRCODE='40001'; END IF;
  IF p_event='export_requested' AND NOT EXISTS(SELECT 1 FROM public.finance_board_pack_events WHERE nonprofit_id=p_nonprofit_id AND revision_id=p_revision_id AND event='approved') THEN
    RAISE EXCEPTION 'Approve this saved revision before requesting its export.' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.finance_board_pack_events(nonprofit_id,pack_id,revision_id,request_id,request_hash,event,export_format,content_hash,source_hash,source_checked_at,actor_id)
  VALUES(p_nonprofit_id,p_pack_id,p_revision_id,p_request_id,v_request_hash,p_event,p_export_format,v_revision.content_hash,v_revision.source_hash,(v_source->>'captured_at')::timestamptz,v_actor)
  RETURNING * INTO v_event;
  RETURN jsonb_build_object('revision',to_jsonb(v_revision)-'request_hash','event',to_jsonb(v_event)-'request_hash','replayed',false);
END $$;

REVOKE ALL ON FUNCTION _internal.finance_board_pack_source(text,date,date),public.guard_finance_board_pack_history() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.get_finance_board_pack_source(text,date,date),
  public.save_finance_board_pack_revision(text,uuid,uuid,integer,text,date,date,text,text,text,text),
  public.get_finance_board_pack(text,uuid,uuid,timestamptz,uuid),public.list_finance_board_packs(text,timestamptz,uuid),
  public.record_finance_board_pack_event(text,uuid,uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_finance_board_pack_source(text,date,date),
  public.save_finance_board_pack_revision(text,uuid,uuid,integer,text,date,date,text,text,text,text),
  public.get_finance_board_pack(text,uuid,uuid,timestamptz,uuid),public.list_finance_board_packs(text,timestamptz,uuid),
  public.record_finance_board_pack_event(text,uuid,uuid,uuid,text,text,text) TO authenticated;

COMMENT ON TABLE public.finance_board_pack_revisions IS 'Immutable financial source snapshots and declared narrative provenance. Totals remain withheld until source reconciliation is established.';
COMMENT ON TABLE public.finance_board_pack_events IS 'Authentic decisions about immutable snapshots. export_requested records authorization to render the stored revision, not file delivery or continuously current books.';
COMMIT;
