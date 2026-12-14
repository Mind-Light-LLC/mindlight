-- Fix on_grant_status_change() so grant awards can post their income
-- transaction. The baseline function referenced two columns that have never
-- existed in this schema:
--   1. financial_transactions.grant_application_id (the canonical column is
--      grant_id; baseline views alias ft.grant_id AS grant_application_id)
--   2. nonprofit_grants.name (the canonical column is grant_name)
-- Every UPDATE of nonprofit_grant_applications.status to 'awarded' with
-- amount_awarded > 0 therefore aborted its whole transaction with
-- undefined_column, since the 2026-04-22 baseline reset. Together with the
-- finance backbone (20260629194636, which creates public.nonprofit_funds,
-- the other missing relation this trigger touches) this makes the award ->
-- income-transaction + fund-balance path work for the first time.
--
-- Rewrites the two column references; no other change. Idempotent
-- (create or replace). Behavior-additive only: the awarded path could never
-- complete before this fix, so nothing that previously worked changes.
--
-- Applied to production 2026-07-13 via MCP execute_sql with a manual
-- migration-history insert (version 20260713201500); this file is the
-- source-of-truth record of that change.

CREATE OR REPLACE FUNCTION public.on_grant_status_change() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE v_funder_name TEXT;
BEGIN
    IF NEW.status = 'awarded' AND (OLD.status IS NULL OR OLD.status != 'awarded') AND COALESCE(NEW.amount_awarded, 0) > 0 THEN
        SELECT grant_name INTO v_funder_name FROM public.nonprofit_grants WHERE id = NEW.grant_opportunity_id LIMIT 1;
        INSERT INTO public.financial_transactions (nonprofit_id, source, transaction_type, transaction_date, amount, description, category, grant_id, program_id, status)
        VALUES (NEW.nonprofit_id, 'grant', 'income', CURRENT_DATE, NEW.amount_awarded, 'Grant awarded: ' || COALESCE(v_funder_name, 'Unknown Foundation'), 'grant_revenue', NEW.id, NEW.program_id, 'approved');
        IF NEW.fund_id IS NOT NULL THEN
            UPDATE public.nonprofit_funds SET balance = balance + NEW.amount_awarded, updated_at = NOW() WHERE id = NEW.fund_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
