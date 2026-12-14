/**
 * Foundation GMS Site Visits & Bilateral Clarification Threads API.
 * Re-exported by `foundationGmsApi.ts`. Zero `any`, zero em dashes.
 */
import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';
import { asClearinghouseError, type ClearinghouseDbClient } from './types';
import type {
  AppendClarificationMessageInput,
  BilateralClarificationThread,
  ClarificationMessage,
  CreateClarificationThreadInput,
  CreateFoundationSiteVisitInput,
  FoundationSiteVisit,
  UpdateFoundationSiteVisitInput,
} from './foundationGmsTypes';

const VISIT_COLS =
  'id, foundation_principal_id, nonprofit_id, submission_id, award_id, tenant_id, visit_title, visit_mode, scheduled_start_at, scheduled_end_at, location_label, status, agenda, shared_summary, lead_visitor_user_id, host_contact_user_id, source_system, source_record_id, created_at, updated_at, deleted_at';
const THREAD_COLS =
  'id, counterparty_principal_id, nonprofit_id, submission_id, award_id, site_visit_id, tenant_id, subject, topic_kind, status, messages, opened_by, resolved_by, resolved_at, last_message_at, source_system, source_record_id, created_at, updated_at, deleted_at';

const db = (): ClearinghouseDbClient => api.supabase as unknown as ClearinghouseDbClient;
const fail = <T>(message: string): ApiResponse<T> => ({ data: null, error: new Error(message) });

async function getCurrentUserId(): Promise<string | null> {
  const authRes = await db().auth.getUser();
  return authRes.data.user?.id ?? null;
}

function wrapList<T>(res: {
  data: T[] | null;
  error: { message: string } | null;
}): ApiResponse<T[]> {
  return res.error
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data ?? [], error: null };
}

function wrapSingle<T>(res: { data: T | null; error: { message: string } | null }): ApiResponse<T> {
  return res.error || !res.data
    ? { data: null, error: asClearinghouseError(res.error) }
    : { data: res.data, error: null };
}

export async function listFoundationSiteVisits(
  foundationPrincipalId: string,
): Promise<ApiResponse<FoundationSiteVisit[]>> {
  const id = foundationPrincipalId.trim();
  if (!id) return fail('foundationPrincipalId is required.');
  const res = await db()
    .from<FoundationSiteVisit>('foundation_site_visits')
    .select(VISIT_COLS)
    .eq('foundation_principal_id', id)
    .is('deleted_at', null)
    .order('scheduled_start_at', { ascending: false })
    .limit(100);
  return wrapList(res);
}

export async function createFoundationSiteVisit(
  input: CreateFoundationSiteVisitInput,
): Promise<ApiResponse<FoundationSiteVisit>> {
  const foundationId = input.foundationPrincipalId.trim();
  const nonprofitId = input.nonprofitId.trim();
  const title = input.visitTitle.trim();
  if (!foundationId || !nonprofitId || !title || !input.scheduledStartAt.trim()) {
    return fail(
      'foundationPrincipalId, nonprofitId, visitTitle, and scheduledStartAt are required.',
    );
  }
  const userId = await getCurrentUserId();
  const res = await db()
    .from<FoundationSiteVisit>('foundation_site_visits')
    .insert({
      foundation_principal_id: foundationId,
      nonprofit_id: nonprofitId,
      submission_id: input.submissionId ?? null,
      award_id: input.awardId ?? null,
      visit_title: title,
      visit_mode: input.visitMode ?? 'in_person',
      scheduled_start_at: input.scheduledStartAt.trim(),
      scheduled_end_at: input.scheduledEndAt ?? null,
      location_label: input.locationLabel?.trim() || null,
      agenda: input.agenda ?? null,
      shared_summary: input.sharedSummary ?? null,
      lead_visitor_user_id: userId,
    })
    .select(VISIT_COLS)
    .single();
  return wrapSingle(res);
}

export async function updateFoundationSiteVisit(
  visitId: string,
  patch: UpdateFoundationSiteVisitInput,
): Promise<ApiResponse<FoundationSiteVisit>> {
  const id = visitId.trim();
  if (!id) return fail('visitId is required.');
  const dbPatch: Record<string, unknown> = {};
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.sharedSummary !== undefined) dbPatch.shared_summary = patch.sharedSummary;
  if (patch.agenda !== undefined) dbPatch.agenda = patch.agenda;
  if (patch.locationLabel !== undefined) dbPatch.location_label = patch.locationLabel;
  if (patch.scheduledStartAt !== undefined) dbPatch.scheduled_start_at = patch.scheduledStartAt;
  if (patch.scheduledEndAt !== undefined) dbPatch.scheduled_end_at = patch.scheduledEndAt;
  const res = await db()
    .from<FoundationSiteVisit>('foundation_site_visits')
    .update(dbPatch)
    .eq('id', id)
    .is('deleted_at', null)
    .select(VISIT_COLS)
    .single();
  return wrapSingle(res);
}

export async function listBilateralClarificationThreads(
  counterpartyPrincipalId: string,
): Promise<ApiResponse<BilateralClarificationThread[]>> {
  const id = counterpartyPrincipalId.trim();
  if (!id) return fail('counterpartyPrincipalId is required.');
  const res = await db()
    .from<BilateralClarificationThread>('bilateral_clarification_threads')
    .select(THREAD_COLS)
    .eq('counterparty_principal_id', id)
    .is('deleted_at', null)
    .order('last_message_at', { ascending: false })
    .limit(100);
  return wrapList(res);
}

export async function createBilateralClarificationThread(
  input: CreateClarificationThreadInput,
): Promise<ApiResponse<BilateralClarificationThread>> {
  const principalId = input.counterpartyPrincipalId.trim();
  const nonprofitId = input.nonprofitId.trim();
  const subject = input.subject.trim();
  if (!principalId || !nonprofitId || !subject) {
    return fail('counterpartyPrincipalId, nonprofitId, and subject are required.');
  }
  const userId = await getCurrentUserId();
  if (!userId) return fail('Authenticated user session is required.');
  const nowIso = new Date().toISOString();
  const initialMessages: ClarificationMessage[] = input.initialMessageBody?.trim()
    ? [
        {
          id: `msg-${Date.now()}`,
          sender_user_id: userId,
          sender_side: input.senderSide ?? 'foundation',
          body: input.initialMessageBody.trim(),
          sent_at: nowIso,
        },
      ]
    : [];
  const res = await db()
    .from<BilateralClarificationThread>('bilateral_clarification_threads')
    .insert({
      counterparty_principal_id: principalId,
      nonprofit_id: nonprofitId,
      submission_id: input.submissionId ?? null,
      award_id: input.awardId ?? null,
      site_visit_id: input.siteVisitId ?? null,
      subject,
      topic_kind: input.topicKind ?? 'general',
      status: input.senderSide === 'nonprofit' ? 'awaiting_counterparty' : 'awaiting_nonprofit',
      messages: initialMessages,
      opened_by: userId,
      last_message_at: nowIso,
    })
    .select(THREAD_COLS)
    .single();
  return wrapSingle(res);
}

export async function appendBilateralClarificationMessage(
  input: AppendClarificationMessageInput,
): Promise<ApiResponse<BilateralClarificationThread>> {
  const id = input.threadId.trim();
  const body = input.body.trim();
  if (!id || !body) return fail('threadId and message body are required.');
  const userId = await getCurrentUserId();
  if (!userId) return fail('Authenticated user session is required.');
  const existing = await db()
    .from<BilateralClarificationThread>('bilateral_clarification_threads')
    .select(THREAD_COLS)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();
  if (existing.error || !existing.data) {
    return fail(existing.error?.message ?? 'Clarification thread not found.');
  }
  const nowIso = new Date().toISOString();
  const nextMessages: ClarificationMessage[] = [
    ...(Array.isArray(existing.data.messages) ? existing.data.messages : []),
    {
      id: `msg-${Date.now()}`,
      sender_user_id: userId,
      sender_side: input.senderSide,
      body,
      citation_token: input.citationToken ?? null,
      sent_at: nowIso,
    },
  ];
  const nextStatus =
    input.nextStatus ??
    (input.senderSide === 'foundation' ? 'awaiting_nonprofit' : 'awaiting_counterparty');
  const dbPatch: Record<string, unknown> = {
    messages: nextMessages,
    status: nextStatus,
    last_message_at: nowIso,
  };
  if (nextStatus === 'resolved' || nextStatus === 'closed') {
    dbPatch.resolved_by = userId;
    dbPatch.resolved_at = nowIso;
  }
  const res = await db()
    .from<BilateralClarificationThread>('bilateral_clarification_threads')
    .update(dbPatch)
    .eq('id', id)
    .is('deleted_at', null)
    .select(THREAD_COLS)
    .single();
  return wrapSingle(res);
}
