/**
 * Confirmed questionnaire persistence into `public.form_responses` plus canonical
 * profile/roster writeback (`volunteer_people`, `people`, `program_enrollments`)
 * with respondent-confirmed provenance (Edge / Deno).
 * Strict TypeScript. Zero `any`. Zero em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { inferCanonicalProfileKey } from './parser.ts';
import type { QuestionnairePersistPayload } from './types.ts';

export interface QuestionnaireWritebackResult {
  readonly ok: boolean;
  readonly formResponseId: string | null;
  readonly volunteerUpdated: boolean;
  readonly personUpdated: boolean;
  readonly enrollmentUpdated: boolean;
  readonly error?: string;
}

const BCP47_SHORT_RE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

function asObject(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

export function buildCanonicalFieldMap(
  payload: QuestionnairePersistPayload,
): Record<string, string | number | boolean> {
  const mapped: Record<string, string | number | boolean> = {};
  for (const field of payload.fields) {
    const val = payload.answers[field.id];
    if (val === undefined || val === '') continue;
    const key = field.profileKey ?? inferCanonicalProfileKey(field.id, field.label) ?? field.id;
    mapped[key] = val;
  }
  return mapped;
}

/**
 * Persist a respondent-confirmed questionnaire submission and sync canonical profile fields.
 * Primary respondent (`householdMemberIndex === 1`) updates profile fields; additional
 * household entries on a shared phone save separate `form_responses` rows without overwriting
 * the primary phone holder's personal T-shirt size or dietary record.
 */
export async function persistConfirmedQuestionnaireResponse(
  client: SupabaseClient,
  payload: QuestionnairePersistPayload,
  nowIso = new Date().toISOString(),
): Promise<QuestionnaireWritebackResult> {
  const { data: formRow, error: formErr } = await client
    .from('nonprofit_forms')
    .select('id, nonprofit_id, response_count, is_active')
    .eq('id', payload.formId)
    .eq('nonprofit_id', payload.nonprofitId)
    .maybeSingle();

  if (formErr || !formRow) {
    return {
      ok: false,
      formResponseId: null,
      volunteerUpdated: false,
      personUpdated: false,
      enrollmentUpdated: false,
      error: formErr?.message ?? 'Form not found for this organization.',
    };
  }
  const fRec = formRow as Record<string, unknown>;
  if (fRec.is_active !== true) {
    return {
      ok: false,
      formResponseId: null,
      volunteerUpdated: false,
      personUpdated: false,
      enrollmentUpdated: false,
      error: 'This questionnaire is closed.',
    };
  }

  const respondentLabel = payload.householdRespondentLabel
    ? `${payload.respondentName || 'Household Member'} (${payload.householdRespondentLabel})`
    : payload.respondentName;

  const answersWithMeta = {
    ...payload.answers,
    _meta: {
      source: 'phone_questionnaire_v1',
      transport: payload.transport,
      locale: payload.locale,
      phone_last4: payload.phone.slice(-4),
      household_member_index: payload.householdMemberIndex,
      respondent_confirmed: true,
      confirmed_at: nowIso,
    },
  };

  const { data: inserted, error: insertErr } = await client
    .from('form_responses')
    .insert({
      form_id: payload.formId,
      nonprofit_id: payload.nonprofitId,
      respondent_name: respondentLabel,
      respondent_email: payload.respondentEmail,
      answers: answersWithMeta,
      submitted_at: nowIso,
    })
    .select('id')
    .single();

  if (insertErr || !inserted) {
    return {
      ok: false,
      formResponseId: null,
      volunteerUpdated: false,
      personUpdated: false,
      enrollmentUpdated: false,
      error: insertErr?.message ?? 'Could not save questionnaire response.',
    };
  }

  const responseId = String((inserted as Record<string, unknown>).id ?? '');
  const priorCount = typeof fRec.response_count === 'number' ? fRec.response_count : 0;
  await client
    .from('nonprofit_forms')
    .update({ response_count: priorCount + 1, updated_at: nowIso })
    .eq('id', payload.formId)
    .eq('nonprofit_id', payload.nonprofitId);

  // Additional household members on a shared phone do not overwrite the primary holder's profile
  if (payload.householdMemberIndex > 1) {
    return {
      ok: true,
      formResponseId: responseId,
      volunteerUpdated: false,
      personUpdated: false,
      enrollmentUpdated: false,
    };
  }

  const canonicalFields = buildCanonicalFieldMap(payload);
  const provenanceStamp = {
    form_id: payload.formId,
    form_response_id: responseId,
    channel: payload.transport,
    locale: payload.locale,
    respondent_confirmed: true,
    confirmed_at: nowIso,
  };

  let volunteerUpdated = false;
  let personUpdated = false;
  let enrollmentUpdated = false;

  // 1. Sync `public.volunteer_people.custom_fields`
  const volLookup = payload.volunteerId
    ? await client
        .from('volunteer_people')
        .select('id, custom_fields')
        .eq('id', payload.volunteerId)
        .eq('nonprofit_id', payload.nonprofitId)
        .maybeSingle()
    : await client
        .from('volunteer_people')
        .select('id, custom_fields')
        .eq('nonprofit_id', payload.nonprofitId)
        .eq('phone', payload.phone)
        .limit(1)
        .maybeSingle();

  const volRow = volLookup.data as Record<string, unknown> | null;
  if (!volLookup.error && volRow && typeof volRow.id === 'string') {
    const nextVolCustom = {
      ...asObject(volRow.custom_fields),
      ...canonicalFields,
      _questionnaire_provenance: provenanceStamp,
    };
    const updVol = await client
      .from('volunteer_people')
      .update({ custom_fields: nextVolCustom, updated_at: nowIso })
      .eq('id', volRow.id)
      .eq('nonprofit_id', payload.nonprofitId);
    volunteerUpdated = !updVol.error;
  }

  // 2. Sync non-restricted `public.people.custom_fields` + `preferred_language`
  const personLookup = payload.personId
    ? await client
        .from('people')
        .select('id, custom_fields, preferred_language, restricted')
        .eq('id', payload.personId)
        .eq('nonprofit_id', payload.nonprofitId)
        .eq('restricted', false)
        .is('deleted_at', null)
        .maybeSingle()
    : await client
        .from('people')
        .select('id, custom_fields, preferred_language, restricted')
        .eq('nonprofit_id', payload.nonprofitId)
        .eq('phone', payload.phone)
        .eq('restricted', false)
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle();

  const personRow = personLookup.data as Record<string, unknown> | null;
  const resolvedPersonId =
    !personLookup.error &&
    personRow &&
    personRow.restricted === false &&
    typeof personRow.id === 'string'
      ? personRow.id
      : null;

  if (resolvedPersonId && personRow) {
    const nextPersonCustom = {
      ...asObject(personRow.custom_fields),
      ...canonicalFields,
      _questionnaire_provenance: provenanceStamp,
    };
    const langCandidate =
      typeof canonicalFields.preferred_language === 'string'
        ? canonicalFields.preferred_language.trim().toLowerCase()
        : payload.locale;
    const personPatch: Record<string, unknown> = {
      custom_fields: nextPersonCustom,
      updated_at: nowIso,
    };
    if (!personRow.preferred_language && BCP47_SHORT_RE.test(langCandidate)) {
      personPatch.preferred_language = langCandidate;
    }
    const updPerson = await client
      .from('people')
      .update(personPatch)
      .eq('id', resolvedPersonId)
      .eq('nonprofit_id', payload.nonprofitId)
      .eq('restricted', false);
    personUpdated = !updPerson.error;
  }

  // 3. Sync `public.program_enrollments.intake` when form belongs to a program
  if (payload.programId && resolvedPersonId) {
    const enrLookup = await client
      .from('program_enrollments')
      .select('id, intake')
      .eq('nonprofit_id', payload.nonprofitId)
      .eq('program_id', payload.programId)
      .eq('person_id', resolvedPersonId)
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle();
    const enrRow = enrLookup.data as Record<string, unknown> | null;
    if (!enrLookup.error && enrRow && typeof enrRow.id === 'string') {
      const nextIntake = {
        ...asObject(enrRow.intake),
        ...canonicalFields,
        _questionnaire_provenance: provenanceStamp,
      };
      const updEnr = await client
        .from('program_enrollments')
        .update({ intake: nextIntake, updated_at: nowIso })
        .eq('id', enrRow.id)
        .eq('nonprofit_id', payload.nonprofitId);
      enrollmentUpdated = !updEnr.error;
    }
  }

  return {
    ok: true,
    formResponseId: responseId,
    volunteerUpdated,
    personUpdated,
    enrollmentUpdated,
  };
}
