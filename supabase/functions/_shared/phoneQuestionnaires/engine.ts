/**
 * Pure state-machine stepper for 1-by-1 text and voice-leapfrog phone questionnaires (Edge / Deno).
 * Strict TypeScript. Zero `any`. Zero I/O. Zero em dashes.
 */

import {
  detectQuestionnaireLocaleFromText,
  getLocaleBundle,
  normalizeQuestionnaireLocale,
  renderQuestionPrompt,
  renderReviewSummary,
  renderSavedReceipt,
} from './copy.ts';
import {
  extractMultiSlotAnswersFromUtterance,
  normalizeFieldAnswer,
  parseInlineFieldRevision,
} from './parser.ts';
import type {
  PhoneQuestionnaireSessionV1,
  PhoneQuestionnaireTransport,
  QuestionnaireDescriptorV1,
  QuestionnaireLocale,
  QuestionnaireStepOutcome,
} from './types.ts';

export const SESSION_TTL_MS = 48 * 60 * 60 * 1000;
export const COMPLETED_HOUSEHOLD_WINDOW_MS = 45 * 60 * 1000;

const CANCEL_RE = /^(?:cancel|quit|exit|abort|cancelar|取消|hinto)$/i;
const SKIP_RE = /^(?:skip|pass|omitir|saltar|跳过|laktawan)$/i;
const BACK_RE = /^(?:back|prev|previous|undo|atras|atrás|返回|上一题|balik)$/i;
const CONFIRM_YES_RE =
  /^(?:y|yes|yep|yeah|confirm|confirmed|save|submit|ok|okay|si|sí|confirmar|guardar|oo|sige|i-save|có|xác\s*nhận|네|확인|저장|نعم|تأكيد|确认|保存|是|好|1|👍)$/i;
const TAPBACK_THUMBS_UP_RE =
  /^I\s+reacted\s+(?:thumbs\s+up|👍|heart|❤️|love)\s+to\s+your\s+message\b/i;
const HOUSEHOLD_ADD_RE =
  /^(?:add|add\s+person|add\s+family(?:\s+member)?|another|another\s+person|agregar|otra\s+persona|添加|加一人|dagdag|magdagdag)$/i;

export function deriveShortFormCode(formId: string): string {
  const alnum = formId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  return alnum.slice(0, 6) || 'form';
}

export function createQuestionnaireSession(args: {
  sessionId: string;
  nonprofitId: string;
  nonprofitName: string;
  formId: string;
  programId?: string | null;
  transport: PhoneQuestionnaireTransport;
  phone: string;
  locale?: string | null;
  descriptor: QuestionnaireDescriptorV1;
  personId?: string | null;
  volunteerId?: string | null;
  respondentName?: string | null;
  respondentEmail?: string | null;
  nowIso?: string;
}): { session: PhoneQuestionnaireSessionV1; openingPrompt: string } {
  const now = args.nowIso ?? new Date().toISOString();
  const expiresAt = new Date(Date.parse(now) + SESSION_TTL_MS).toISOString();
  const locale: QuestionnaireLocale = normalizeQuestionnaireLocale(args.locale, 'en');
  const shortCode = deriveShortFormCode(args.formId);
  const session: PhoneQuestionnaireSessionV1 = {
    kind: 'phone_questionnaire_session_v1',
    sessionId: args.sessionId,
    nonprofitId: args.nonprofitId,
    nonprofitName: args.nonprofitName,
    formId: args.formId,
    programId: args.programId ?? null,
    shortCode,
    transport: args.transport,
    phone: args.phone,
    locale,
    status: 'collecting',
    descriptor: args.descriptor,
    currentFieldIndex: 0,
    draftAnswers: {},
    personId: args.personId ?? null,
    volunteerId: args.volunteerId ?? null,
    respondentName: args.respondentName ?? null,
    respondentEmail: args.respondentEmail ?? null,
    householdMemberIndex: 1,
    householdRespondentLabel: null,
    lastResponseId: null,
    startedAt: now,
    updatedAt: now,
    expiresAt,
  };
  const openingPrompt = renderQuestionPrompt({
    locale,
    nonprofitName: args.nonprofitName,
    descriptor: args.descriptor,
    fieldIndex: 0,
    respondentName: args.respondentName,
    includeIntro: true,
  });
  return { session, openingPrompt };
}

function findNextUnansweredIndex(
  session: PhoneQuestionnaireSessionV1,
  answers: Readonly<Record<string, string | number | boolean>>,
  fromIndex: number,
): number {
  const fields = session.descriptor.fields;
  for (let i = fromIndex; i < fields.length; i += 1) {
    if (answers[fields[i].id] === undefined) return i;
  }
  for (let i = 0; i < fromIndex; i += 1) {
    if (fields[i].required && answers[fields[i].id] === undefined) return i;
  }
  return -1;
}

export function isSessionActiveForTurn(
  session: PhoneQuestionnaireSessionV1,
  inboundText: string,
  nowMs = Date.now(),
): boolean {
  const expMs = Date.parse(session.expiresAt);
  if (Number.isFinite(expMs) && nowMs > expMs) return false;
  if (session.status === 'collecting' || session.status === 'awaiting_confirm') return true;
  if (session.status === 'completed') {
    const updMs = Date.parse(session.updatedAt);
    const withinWindow = Number.isFinite(updMs) && nowMs - updMs <= COMPLETED_HOUSEHOLD_WINDOW_MS;
    return withinWindow && HOUSEHOLD_ADD_RE.test(inboundText.trim());
  }
  return false;
}

/** Advance a live `PhoneQuestionnaireSessionV1` by one inbound text or transcribed voice utterance. */
export function advanceQuestionnaireSession(
  session: PhoneQuestionnaireSessionV1,
  rawInbound: string,
  nowIso = new Date().toISOString(),
  linePhone?: string | null,
): QuestionnaireStepOutcome {
  const trimmed = rawInbound.trim();
  const locale = detectQuestionnaireLocaleFromText(trimmed, session.locale);
  const bundle = getLocaleBundle(locale);
  const fields = session.descriptor.fields;

  // Post-completion household member add-on ("ADD")
  if (session.status === 'completed') {
    if (!HOUSEHOLD_ADD_RE.test(trimmed)) {
      return { handled: false, nextSession: session, replyParts: [], persistPayload: null };
    }
    const nextIdx = session.householdMemberIndex + 1;
    const hhLabel = `#${nextIdx}`;
    const restarted: PhoneQuestionnaireSessionV1 = {
      ...session,
      locale,
      status: 'collecting',
      currentFieldIndex: 0,
      draftAnswers: {},
      householdMemberIndex: nextIdx,
      householdRespondentLabel: hhLabel,
      updatedAt: nowIso,
    };
    const prompt = renderQuestionPrompt({
      locale,
      nonprofitName: restarted.nonprofitName,
      descriptor: restarted.descriptor,
      fieldIndex: 0,
      householdLabel: hhLabel,
    });
    return {
      handled: true,
      nextSession: restarted,
      replyParts: [`${bundle.householdStarted(nextIdx)}\n\n${prompt}`],
      persistPayload: null,
    };
  }

  if (session.status === 'cancelled') {
    return { handled: false, nextSession: session, replyParts: [], persistPayload: null };
  }

  // Cancel / opt-out exit
  if (CANCEL_RE.test(trimmed)) {
    const cancelled: PhoneQuestionnaireSessionV1 = {
      ...session,
      locale,
      status: 'cancelled',
      updatedAt: nowIso,
    };
    return {
      handled: true,
      nextSession: cancelled,
      replyParts: [bundle.cancelledText(session.nonprofitName)],
      persistPayload: null,
    };
  }

  // Confirmation stage
  if (session.status === 'awaiting_confirm') {
    if (CONFIRM_YES_RE.test(trimmed) || TAPBACK_THUMBS_UP_RE.test(trimmed)) {
      const completed: PhoneQuestionnaireSessionV1 = {
        ...session,
        locale,
        status: 'completed',
        updatedAt: nowIso,
      };
      return {
        handled: true,
        nextSession: completed,
        replyParts: renderSavedReceipt({
          locale,
          nonprofitName: session.nonprofitName,
          formId: session.formId,
          shortCode: session.shortCode,
          confirmationMessage: session.descriptor.confirmationMessage,
          linePhone,
        }),
        persistPayload: {
          nonprofitId: session.nonprofitId,
          formId: session.formId,
          programId: session.programId,
          phone: session.phone,
          locale,
          transport: session.transport,
          personId: session.personId,
          volunteerId: session.volunteerId,
          respondentName: session.respondentName,
          respondentEmail: session.respondentEmail,
          householdMemberIndex: session.householdMemberIndex,
          householdRespondentLabel: session.householdRespondentLabel,
          answers: session.draftAnswers,
          fields,
        },
        suggestedTapback: '❤️',
      };
    }

    if (BACK_RE.test(trimmed)) {
      const lastIdx = Math.max(0, fields.length - 1);
      const nextAnswers = { ...session.draftAnswers };
      delete nextAnswers[fields[lastIdx].id];
      const collecting: PhoneQuestionnaireSessionV1 = {
        ...session,
        locale,
        status: 'collecting',
        currentFieldIndex: lastIdx,
        draftAnswers: nextAnswers,
        updatedAt: nowIso,
      };
      return {
        handled: true,
        nextSession: collecting,
        replyParts: [
          renderQuestionPrompt({
            locale,
            nonprofitName: session.nonprofitName,
            descriptor: session.descriptor,
            fieldIndex: lastIdx,
            householdLabel: session.householdRespondentLabel,
          }),
        ],
        persistPayload: null,
      };
    }

    const revision = parseInlineFieldRevision(fields, trimmed, locale);
    if (revision) {
      const nextAnswers = { ...session.draftAnswers, [revision.fieldId]: revision.value };
      const updated: PhoneQuestionnaireSessionV1 = {
        ...session,
        locale,
        draftAnswers: nextAnswers,
        updatedAt: nowIso,
      };
      return {
        handled: true,
        nextSession: updated,
        replyParts: [
          renderReviewSummary({
            locale,
            nonprofitName: session.nonprofitName,
            fields,
            answers: nextAnswers,
          }),
        ],
        persistPayload: null,
      };
    }

    return {
      handled: true,
      nextSession: { ...session, locale, updatedAt: nowIso },
      replyParts: [
        renderReviewSummary({
          locale,
          nonprofitName: session.nonprofitName,
          fields,
          answers: session.draftAnswers,
        }),
      ],
      persistPayload: null,
    };
  }

  // Collecting stage: handle BACK
  const curIdx = Math.min(Math.max(0, session.currentFieldIndex), fields.length - 1);
  const curField = fields[curIdx];

  if (BACK_RE.test(trimmed) && curIdx > 0) {
    const prevIdx = curIdx - 1;
    const nextAnswers = { ...session.draftAnswers };
    delete nextAnswers[fields[prevIdx].id];
    const rewound: PhoneQuestionnaireSessionV1 = {
      ...session,
      locale,
      currentFieldIndex: prevIdx,
      draftAnswers: nextAnswers,
      updatedAt: nowIso,
    };
    return {
      handled: true,
      nextSession: rewound,
      replyParts: [
        renderQuestionPrompt({
          locale,
          nonprofitName: session.nonprofitName,
          descriptor: session.descriptor,
          fieldIndex: prevIdx,
          householdLabel: session.householdRespondentLabel,
        }),
      ],
      persistPayload: null,
    };
  }

  // Handle SKIP on optional fields
  if (SKIP_RE.test(trimmed)) {
    if (curField.required) {
      return {
        handled: true,
        nextSession: { ...session, locale, updatedAt: nowIso },
        replyParts: [bundle.requiredFieldHint],
        persistPayload: null,
      };
    }
    const nextIdx = findNextUnansweredIndex(session, session.draftAnswers, curIdx + 1);
    if (nextIdx === -1) {
      const confirming: PhoneQuestionnaireSessionV1 = {
        ...session,
        locale,
        status: 'awaiting_confirm',
        updatedAt: nowIso,
      };
      return {
        handled: true,
        nextSession: confirming,
        replyParts: [
          renderReviewSummary({
            locale,
            nonprofitName: session.nonprofitName,
            fields,
            answers: session.draftAnswers,
          }),
        ],
        persistPayload: null,
      };
    }
    const advanced: PhoneQuestionnaireSessionV1 = {
      ...session,
      locale,
      currentFieldIndex: nextIdx,
      updatedAt: nowIso,
    };
    return {
      handled: true,
      nextSession: advanced,
      replyParts: [
        renderQuestionPrompt({
          locale,
          nonprofitName: session.nonprofitName,
          descriptor: session.descriptor,
          fieldIndex: nextIdx,
          householdLabel: session.householdRespondentLabel,
        }),
      ],
      persistPayload: null,
    };
  }

  // Try voice/multi-slot leapfrog extraction first when multiple answers arrive in one turn
  const multi = extractMultiSlotAnswersFromUtterance(fields, trimmed, locale);
  let mergedAnswers: Record<string, string | number | boolean> = { ...session.draftAnswers };
  if (Object.keys(multi).length >= 2) {
    mergedAnswers = { ...mergedAnswers, ...multi };
  } else {
    const single = normalizeFieldAnswer(curField, trimmed, locale);
    if (!single.ok) {
      return {
        handled: true,
        nextSession: { ...session, locale, updatedAt: nowIso },
        replyParts: [single.errorText],
        persistPayload: null,
      };
    }
    mergedAnswers[curField.id] = single.value;
  }

  const nextIdx = findNextUnansweredIndex(
    session,
    mergedAnswers,
    Object.keys(multi).length >= 2 ? 0 : curIdx + 1,
  );
  if (nextIdx === -1) {
    const confirming: PhoneQuestionnaireSessionV1 = {
      ...session,
      locale,
      status: 'awaiting_confirm',
      draftAnswers: mergedAnswers,
      updatedAt: nowIso,
    };
    return {
      handled: true,
      nextSession: confirming,
      replyParts: [
        renderReviewSummary({
          locale,
          nonprofitName: session.nonprofitName,
          fields,
          answers: mergedAnswers,
        }),
      ],
      persistPayload: null,
      suggestedTapback: '👍',
    };
  }

  const progressed: PhoneQuestionnaireSessionV1 = {
    ...session,
    locale,
    currentFieldIndex: nextIdx,
    draftAnswers: mergedAnswers,
    updatedAt: nowIso,
  };
  return {
    handled: true,
    nextSession: progressed,
    replyParts: [
      renderQuestionPrompt({
        locale,
        nonprofitName: session.nonprofitName,
        descriptor: session.descriptor,
        fieldIndex: nextIdx,
        householdLabel: session.householdRespondentLabel,
      }),
    ],
    persistPayload: null,
  };
}
