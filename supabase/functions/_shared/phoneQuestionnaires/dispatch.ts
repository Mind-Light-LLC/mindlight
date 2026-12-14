/**
 * Governed coordinator-to-cohort questionnaire staging (`phil_work_items`) and
 * human-approved outward dispatch with iMessage-first + Twilio SMS fallback (Edge / Deno).
 * Strict TypeScript. Zero `any`. Zero em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  loadNonprofitConfidentialPosture,
  type PhotonOutboundDeps,
  sendPhotonOutboundImessage,
} from '../philNotify/photonOutbound.ts';
import { normalizeQuestionnaireLocale } from './copy.ts';
import { createQuestionnaireSession } from './engine.ts';
import { parseQuestionnaireFormRow } from './parser.ts';
import { normalizeE164Phone, saveQuestionnaireSession } from './store.ts';
import type { QuestionnaireDescriptorV1, QuestionnaireLocale } from './types.ts';

export const QUESTIONNAIRE_DISPATCH_CAPABILITY_KEY = 'phone_questionnaire_dispatch' as const;
const MAX_COHORT_RECIPIENTS = 100;

export type QuestionnaireAudience = 'volunteers' | 'participants' | 'all';

export interface QuestionnaireRecipient {
  readonly phone: string;
  readonly displayName: string | null;
  readonly email: string | null;
  readonly locale: QuestionnaireLocale;
  readonly volunteerId: string | null;
  readonly personId: string | null;
}

export interface CohortResolution {
  readonly ok: boolean;
  readonly recipients: QuestionnaireRecipient[];
  readonly skippedSuppressed: number;
  readonly error?: string;
}

export async function sha256HexLower(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input.trim().toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Resolve non-restricted, non-suppressed phone recipients for a workspace cohort. */
export async function resolveQuestionnaireCohort(
  client: SupabaseClient,
  args: { nonprofitId: string; audience: QuestionnaireAudience },
): Promise<CohortResolution> {
  const byPhone = new Map<string, QuestionnaireRecipient>();

  if (args.audience === 'volunteers' || args.audience === 'all') {
    const { data: vols, error: volErr } = await client
      .from('volunteer_people')
      .select('id, first_name, last_name, email, phone, status')
      .eq('nonprofit_id', args.nonprofitId)
      .eq('status', 'active')
      .limit(MAX_COHORT_RECIPIENTS);
    if (volErr) {
      return { ok: false, recipients: [], skippedSuppressed: 0, error: volErr.message };
    }
    for (const raw of (vols ?? []) as Array<Record<string, unknown>>) {
      const phone = normalizeE164Phone(raw.phone);
      if (!phone || byPhone.has(phone)) continue;
      const name = [raw.first_name, raw.last_name]
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .join(' ');
      byPhone.set(phone, {
        phone,
        displayName: name || null,
        email: typeof raw.email === 'string' && raw.email.trim() ? raw.email.trim() : null,
        locale: 'en',
        volunteerId: typeof raw.id === 'string' ? raw.id : null,
        personId: null,
      });
    }
  }

  // Always check non-restricted `people` either to include participants or enrich volunteer locale
  const { data: peopleRows, error: peopleErr } = await client
    .from('people')
    .select('id, display_name, email, phone, restricted, preferred_language')
    .eq('nonprofit_id', args.nonprofitId)
    .eq('restricted', false)
    .is('deleted_at', null)
    .limit(MAX_COHORT_RECIPIENTS);
  if (peopleErr) {
    return { ok: false, recipients: [], skippedSuppressed: 0, error: peopleErr.message };
  }
  for (const raw of (peopleRows ?? []) as Array<Record<string, unknown>>) {
    if (raw.restricted === true) continue;
    const phone = normalizeE164Phone(raw.phone);
    if (!phone) continue;
    const locale = normalizeQuestionnaireLocale(
      typeof raw.preferred_language === 'string' ? raw.preferred_language : null,
      'en',
    );
    const existing = byPhone.get(phone);
    if (existing) {
      byPhone.set(phone, {
        ...existing,
        locale,
        personId: typeof raw.id === 'string' ? raw.id : null,
        displayName:
          existing.displayName ||
          (typeof raw.display_name === 'string' && raw.display_name.trim()
            ? raw.display_name.trim()
            : null),
      });
    } else if (args.audience === 'participants' || args.audience === 'all') {
      byPhone.set(phone, {
        phone,
        displayName:
          typeof raw.display_name === 'string' && raw.display_name.trim()
            ? raw.display_name.trim()
            : null,
        email: typeof raw.email === 'string' && raw.email.trim() ? raw.email.trim() : null,
        locale,
        volunteerId: null,
        personId: typeof raw.id === 'string' ? raw.id : null,
      });
    }
  }

  const candidates = [...byPhone.values()].slice(0, MAX_COHORT_RECIPIENTS);
  if (candidates.length === 0) {
    return { ok: true, recipients: [], skippedSuppressed: 0 };
  }

  // Check SHA-256 `communication_suppression` (`channel = 'sms'`, fail closed on error)
  const hashPairs = await Promise.all(
    candidates.map(async (c) => ({ recipient: c, hash: await sha256HexLower(c.phone) })),
  );
  const { data: supRows, error: supErr } = await client
    .from('communication_suppression')
    .select('subject_hash')
    .eq('nonprofit_id', args.nonprofitId)
    .eq('channel', 'sms')
    .is('deleted_at', null)
    .in(
      'subject_hash',
      hashPairs.map((p) => p.hash),
    );
  if (supErr) {
    return {
      ok: false,
      recipients: [],
      skippedSuppressed: 0,
      error: 'Could not verify communication opt-out list; refusing dispatch.',
    };
  }
  const suppressedHashes = new Set(
    ((supRows ?? []) as Array<Record<string, unknown>>)
      .map((r) => (typeof r.subject_hash === 'string' ? r.subject_hash : ''))
      .filter(Boolean),
  );

  const allowed: QuestionnaireRecipient[] = [];
  let skippedSuppressed = 0;
  for (const pair of hashPairs) {
    if (suppressedHashes.has(pair.hash)) {
      skippedSuppressed += 1;
    } else {
      allowed.push(pair.recipient);
    }
  }
  return { ok: true, recipients: allowed, skippedSuppressed };
}

export interface StageCohortDispatchResult {
  readonly ok: boolean;
  readonly status: number;
  readonly workItemId?: string;
  readonly formId?: string;
  readonly formTitle?: string;
  readonly recipientCount?: number;
  readonly skippedSuppressed?: number;
  readonly error?: string;
}

/** Stage a questionnaire cohort dispatch into `public.phil_work_items` (`pending_approval`). */
export async function stageQuestionnaireCohortDispatch(
  client: SupabaseClient,
  args: {
    nonprofitId: string;
    userId: string;
    audience: QuestionnaireAudience;
    formId?: string | null;
    descriptor?: QuestionnaireDescriptorV1 | null;
    programId?: string | null;
    source?: string;
    nowIso?: string;
  },
): Promise<StageCohortDispatchResult> {
  const now = args.nowIso ?? new Date().toISOString();
  const confidential = await loadNonprofitConfidentialPosture(client, args.nonprofitId);
  if (confidential) {
    return {
      ok: false,
      status: 403,
      error:
        'Confidential-mode organizations cannot dispatch consumer SMS or iMessage questionnaires.',
    };
  }

  let resolvedFormId = args.formId?.trim() || '';
  let resolvedProgramId = args.programId ?? null;
  let resolvedDescriptor: QuestionnaireDescriptorV1 | null = args.descriptor ?? null;

  if (resolvedFormId) {
    const { data: fRow, error: fErr } = await client
      .from('nonprofit_forms')
      .select(
        'id, nonprofit_id, program_id, title, description, questions, confirmation_message, is_active',
      )
      .eq('id', resolvedFormId)
      .eq('nonprofit_id', args.nonprofitId)
      .maybeSingle();
    if (fErr || !fRow) {
      return {
        ok: false,
        status: 404,
        error: 'Selected form was not found for this organization.',
      };
    }
    const rec = fRow as Record<string, unknown>;
    resolvedDescriptor = parseQuestionnaireFormRow(rec);
    resolvedProgramId = typeof rec.program_id === 'string' ? rec.program_id : null;
    if (!resolvedDescriptor) {
      return { ok: false, status: 422, error: 'Selected form has no valid questions to send.' };
    }
    if (rec.is_active !== true) {
      await client
        .from('nonprofit_forms')
        .update({ is_active: true, allow_anonymous: true, updated_at: now })
        .eq('id', resolvedFormId)
        .eq('nonprofit_id', args.nonprofitId);
    }
  } else if (resolvedDescriptor) {
    const { data: createdForm, error: createErr } = await client
      .from('nonprofit_forms')
      .insert({
        nonprofit_id: args.nonprofitId,
        program_id: resolvedProgramId,
        title: resolvedDescriptor.title,
        description: resolvedDescriptor.description ?? null,
        form_type: 'custom',
        questions: resolvedDescriptor,
        is_active: true,
        allow_anonymous: true,
        collect_email: false,
        confirmation_message: resolvedDescriptor.confirmationMessage ?? null,
        response_count: 0,
        created_by: args.userId,
      })
      .select('id')
      .single();
    if (createErr || !createdForm) {
      return {
        ok: false,
        status: 500,
        error: createErr?.message ?? 'Could not create questionnaire form.',
      };
    }
    resolvedFormId = String((createdForm as Record<string, unknown>).id ?? '');
  } else {
    return {
      ok: false,
      status: 400,
      error: 'Provide either formId or a questionnaire descriptor.',
    };
  }

  const cohort = await resolveQuestionnaireCohort(client, {
    nonprofitId: args.nonprofitId,
    audience: args.audience,
  });
  if (!cohort.ok) {
    return { ok: false, status: 500, error: cohort.error ?? 'Could not resolve recipient cohort.' };
  }
  if (cohort.recipients.length === 0) {
    return {
      ok: false,
      status: 422,
      error:
        'No active recipients with a valid, opted-in phone number were found for that audience.',
    };
  }

  const title = `Send "${resolvedDescriptor.title}" (${resolvedDescriptor.fields.length} questions) to ${cohort.recipients.length} ${args.audience}`;
  const draftAction = {
    kind: 'phone_questionnaire_dispatch_v1',
    formId: resolvedFormId,
    formTitle: resolvedDescriptor.title,
    programId: resolvedProgramId,
    audience: args.audience,
    questionCount: resolvedDescriptor.fields.length,
    questionLabels: resolvedDescriptor.fields.map((f) => f.label),
    recipientCount: cohort.recipients.length,
    skippedSuppressed: cohort.skippedSuppressed,
    recipientsPreview: cohort.recipients.slice(0, 8).map((r) => ({
      name: r.displayName ?? 'Community member',
      phoneLast4: r.phone.slice(-4),
      locale: r.locale,
    })),
  };

  const { data: workRow, error: workErr } = await client
    .from('phil_work_items')
    .insert({
      nonprofit_id: args.nonprofitId,
      assistant_key: 'phil',
      capability_key: QUESTIONNAIRE_DISPATCH_CAPABILITY_KEY,
      title,
      description: `Sends Question 1 over iMessage (with SMS fallback) in each recipient's preferred language and collects confirmed answers.`,
      status: 'pending_approval',
      priority: 'normal',
      draft_action: draftAction,
      approval_route: { requiredRole: 'approver' },
      trace: { source: args.source ?? 'workspace', staged_at: now },
      requested_by: args.userId,
      entity_version: 1,
      decided_out_of_route: false,
    })
    .select('id')
    .single();

  if (workErr || !workRow) {
    return {
      ok: false,
      status: 500,
      error: workErr?.message ?? 'Could not stage approval work item.',
    };
  }

  return {
    ok: true,
    status: 200,
    workItemId: String((workRow as Record<string, unknown>).id ?? ''),
    formId: resolvedFormId,
    formTitle: resolvedDescriptor.title,
    recipientCount: cohort.recipients.length,
    skippedSuppressed: cohort.skippedSuppressed,
  };
}

export interface QuestionnaireDispatchDeps {
  readonly photonDeps?: PhotonOutboundDeps;
  readonly sendTwilioSms?: (
    to: string,
    body: string,
  ) => Promise<{ ok: boolean; sid?: string | null; error?: string }>;
  readonly readEnv?: (key: string) => string | undefined;
}

async function defaultSendTwilioSms(
  to: string,
  body: string,
  readEnv: (key: string) => string | undefined = (k) => Deno.env.get(k),
): Promise<{ ok: boolean; sid?: string | null; error?: string }> {
  const accountSid = (readEnv('TWILIO_ACCOUNT_SID') ?? '').trim();
  const authToken = (readEnv('TWILIO_AUTH_TOKEN') ?? '').trim();
  const fromNumber = (readEnv('TWILIO_PHONE_NUMBER') ?? '').trim();
  if (!accountSid || !authToken || !fromNumber) {
    return { ok: false, error: 'twilio_unconfigured' };
  }
  try {
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ From: fromNumber, To: to, Body: body }),
      },
    );
    if (!resp.ok) return { ok: false, error: `twilio_http_${resp.status}` };
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: true, sid: typeof json.sid === 'string' ? json.sid : null };
  } catch {
    return { ok: false, error: 'twilio_network_error' };
  }
}

export interface ApproveCohortDispatchResult {
  readonly ok: boolean;
  readonly status: number;
  readonly workItemId?: string;
  readonly sentImessage?: number;
  readonly sentSms?: number;
  readonly skippedSuppressed?: number;
  readonly failed?: number;
  readonly error?: string;
}

/** Execute a human-approved `phil_work_items` questionnaire cohort dispatch. */
export async function approveAndSendQuestionnaireCohortDispatch(
  client: SupabaseClient,
  args: {
    nonprofitId: string;
    workItemId: string;
    approverUserId: string;
    nowIso?: string;
  },
  deps: QuestionnaireDispatchDeps = {},
): Promise<ApproveCohortDispatchResult> {
  const now = args.nowIso ?? new Date().toISOString();
  const confidential = await loadNonprofitConfidentialPosture(client, args.nonprofitId);
  if (confidential) {
    return {
      ok: false,
      status: 403,
      error:
        'Confidential-mode organizations cannot dispatch consumer SMS or iMessage questionnaires.',
    };
  }

  const { data: itemRow, error: itemErr } = await client
    .from('phil_work_items')
    .select('id, nonprofit_id, capability_key, status, draft_action')
    .eq('id', args.workItemId)
    .eq('nonprofit_id', args.nonprofitId)
    .maybeSingle();

  if (itemErr || !itemRow) {
    return { ok: false, status: 404, error: 'Staged questionnaire approval item not found.' };
  }
  const item = itemRow as Record<string, unknown>;
  if (item.capability_key !== QUESTIONNAIRE_DISPATCH_CAPABILITY_KEY) {
    return { ok: false, status: 422, error: 'Work item is not a phone questionnaire dispatch.' };
  }
  if (item.status !== 'pending_approval' && item.status !== 'approved') {
    return { ok: false, status: 409, error: `Work item is already ${String(item.status)}.` };
  }

  const draft =
    item.draft_action && typeof item.draft_action === 'object'
      ? (item.draft_action as Record<string, unknown>)
      : {};
  const formId = typeof draft.formId === 'string' ? draft.formId : '';
  const audienceRaw = typeof draft.audience === 'string' ? draft.audience : 'volunteers';
  const audience: QuestionnaireAudience =
    audienceRaw === 'participants' || audienceRaw === 'all' ? audienceRaw : 'volunteers';

  const [{ data: formData }, { data: orgData }] = await Promise.all([
    client
      .from('nonprofit_forms')
      .select(
        'id, nonprofit_id, program_id, title, description, questions, confirmation_message, is_active',
      )
      .eq('id', formId)
      .eq('nonprofit_id', args.nonprofitId)
      .maybeSingle(),
    client.from('nonprofits').select('id, name').eq('id', args.nonprofitId).maybeSingle(),
  ]);

  if (!formData) {
    return { ok: false, status: 404, error: 'Questionnaire form no longer exists.' };
  }
  const fRec = formData as Record<string, unknown>;
  const descriptor = parseQuestionnaireFormRow(fRec);
  if (!descriptor) {
    return { ok: false, status: 422, error: 'Questionnaire form has invalid questions.' };
  }
  const nonprofitName =
    typeof (orgData as Record<string, unknown> | null)?.name === 'string'
      ? String((orgData as Record<string, unknown>).name)
      : 'Nonprofit Team';

  // Re-evaluate cohort & suppression live at send time
  const cohort = await resolveQuestionnaireCohort(client, {
    nonprofitId: args.nonprofitId,
    audience,
  });
  if (!cohort.ok) {
    return { ok: false, status: 500, error: cohort.error ?? 'Cohort check failed.' };
  }

  let sentImessage = 0;
  let sentSms = 0;
  let failed = 0;
  const sendSmsFn =
    deps.sendTwilioSms ??
    ((to: string, body: string) => defaultSendTwilioSms(to, body, deps.readEnv));

  for (const recipient of cohort.recipients) {
    const created = createQuestionnaireSession({
      sessionId: crypto.randomUUID(),
      nonprofitId: args.nonprofitId,
      nonprofitName,
      formId,
      programId: typeof fRec.program_id === 'string' ? fRec.program_id : null,
      transport: 'imessage',
      phone: recipient.phone,
      locale: recipient.locale,
      descriptor,
      personId: recipient.personId,
      volunteerId: recipient.volunteerId,
      respondentName: recipient.displayName,
      respondentEmail: recipient.email,
      nowIso: now,
    });

    const photonRes = await sendPhotonOutboundImessage(
      {
        phone: recipient.phone,
        text: created.openingPrompt,
        nonprofitId: args.nonprofitId,
        hipaaOrConfidentialMode: false,
        dedupeKey: `q-dispatch:${args.workItemId}:${recipient.phone}`,
        nowIso: now,
      },
      { client, ...deps.photonDeps },
    );

    if (photonRes.sent) {
      await saveQuestionnaireSession(client, created.session);
      sentImessage += 1;
      continue;
    }

    // Fallback to Twilio SMS when recipient is not on iMessage or Photon is unconfigured
    if (photonRes.reason === 'not_registered' || photonRes.reason === 'photon_unconfigured') {
      const smsRes = await sendSmsFn(recipient.phone, created.openingPrompt);
      if (smsRes.ok) {
        await saveQuestionnaireSession(client, { ...created.session, transport: 'sms' });
        sentSms += 1;
        continue;
      }
    }
    failed += 1;
  }

  const note = `Sent Question 1: ${sentImessage} iMessage, ${sentSms} SMS, ${cohort.skippedSuppressed} opted-out skipped, ${failed} failed.`;
  await client
    .from('phil_work_items')
    .update({
      status: 'executed',
      approved_by: args.approverUserId,
      approved_at: now,
      executed_at: now,
      resolution_note: note,
      updated_at: now,
    })
    .eq('id', args.workItemId)
    .eq('nonprofit_id', args.nonprofitId);

  return {
    ok: true,
    status: 200,
    workItemId: args.workItemId,
    sentImessage,
    sentSms,
    skippedSuppressed: cohort.skippedSuppressed,
    failed,
  };
}
