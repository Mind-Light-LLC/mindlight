import {
  requestPhilTacticalShapedForClient,
  type PhilStreamHandlers,
} from '../runtime/assistantSession';
import {
  attachPhilTurnRuntimeMeta,
  decidePhilDashboardRuntimePath,
  logPhilRuntimePathDecision,
} from './philDashboardRuntimePath';
import { fileToPhilAttachmentModality } from '../runtime/philAttachmentModality';

// v3 is the single Phil runtime. The dashboard chat turn always routes to the
// `phil` Edge function via `requestPhilTacticalShapedForClient`. The legacy
// v1 (`phil-api`) and v2 (`phil-v2`) client paths were removed in the v1/v2 ->
// v3 cutover. See docs/engineering/PHIL_HARNESS.md.

// Every field here is consumed by the turn — either forwarded to
// `requestPhilTacticalShapedForClient` or read locally (e.g. `sentAttachment`
// for attachment-kind meta). Do not add fields the turn does not consume.
export type PhilDashboardTacticalTurnArgs = {
  abortSignal?: AbortSignal;
  nonprofitId: string;
  userMessage: string;
  /** History excluding the latest user line. */
  historyForTactical: Array<{ role: string; content: string }>;
  assistantRuntime: unknown;
  activeConversationId: string | null;
  sentAttachment: File | null;
  philSettings: Record<string, unknown>;
  modeKey: string;
  /**
   * The dock's hosting window root mode key ('grants'), or null outside a
   * hosted dock; threaded into the v3 body as `pageContext` so Phil can
   * situate "here" / "this page". The Edge sanitizes it.
   */
  pageContext?: string | null;
  /** The id of the record open in that window, or null (entity deixis pointer). */
  pageEntityId?: string | null;
  /** The program whose workspace the turn was sent from, or null (read scope). */
  programId?: string | null;
  /** The money row bound to this turn, or null. Pointer only; re-checked at the Edge. */
  transactionId?: string | null;
  /** Uploaded attachment references ({ kind, mediaType, storagePath }) for this turn. */
  attachments?: Array<{ kind: string; mediaType: string; storagePath: string }>;
  clientDebugId?: string | null;
  /** Active UI locale; threaded into the v3 prompt so Phil answers in it. */
  locale?: string | null;
  /** Live v3 stream relay (token deltas + plan/step/tool frames). */
  streamHandlers?: PhilStreamHandlers | null;
  /**
   * The grant opportunity this turn is anchored to, forwarded to the v3 body so
   * `grant_draft` has something to ground against. This is the OPPORTUNITY id,
   * never the application id: they are different rows.
   */
  opportunityId?: string | null;
  /**
   * Explicit sections for a drafting turn ({ id, text, section? }). The grant
   * writing surface sends the one section the user has open; the Edge trims and
   * bounds them.
   */
  inlineSections?: Array<{ id: string; text: string; section?: string }>;
  /** A revise of one section: the draft on the sheet plus what to change. */
  revise?: { sectionId: string; priorText: string; instruction: string } | null;
};

export async function runPhilDashboardTacticalTurn(args: PhilDashboardTacticalTurnArgs) {
  const {
    abortSignal,
    nonprofitId,
    userMessage,
    historyForTactical,
    assistantRuntime,
    activeConversationId,
    sentAttachment,
    modeKey,
    clientDebugId = null,
    streamHandlers = null,
  } = args;

  const attachmentKinds = sentAttachment ? [fileToPhilAttachmentModality(sentAttachment)] : [];
  const pathDecision = decidePhilDashboardRuntimePath();
  logPhilRuntimePathDecision(pathDecision, clientDebugId);

  // The person's Phil AI settings. Only known values are forwarded; anything
  // else stays local, so a stale or hand-edited client value can never reach a
  // system prompt. The edge bounds all three again on arrival.
  //
  // Response length was the ONLY one of these that shipped. Tone, proactivity,
  // temperature, the memory switches and grant discovery were all collected by
  // the settings panel, written to localStorage, and read by nothing: the
  // panel said "Saved on this device" and what it meant was "saved nowhere that
  // matters". Founder note 2026-08-13: the settings should "actually affect the
  // way Phil interacts with the users".
  const rawResponseLength = args.philSettings?.responseLength;
  const responseLength =
    rawResponseLength === 'concise' ||
    rawResponseLength === 'balanced' ||
    rawResponseLength === 'detailed'
      ? rawResponseLength
      : null;

  const rawTone = args.philSettings?.tone;
  const tone =
    rawTone === 'professional' ||
    rawTone === 'conversational' ||
    rawTone === 'urgent' ||
    rawTone === 'clinical'
      ? rawTone
      : null;

  const rawProactivity = args.philSettings?.proactivity;
  const proactivity =
    rawProactivity === 'minimal' || rawProactivity === 'moderate' || rawProactivity === 'proactive'
      ? rawProactivity
      : null;

  const shaped = await requestPhilTacticalShapedForClient({
    nonprofitId,
    prompt: userMessage,
    history: historyForTactical,
    conversationId: activeConversationId,
    clientDebugId: clientDebugId ?? null,
    runtime: (assistantRuntime as Record<string, unknown> | null) ?? null,
    modeKey,
    pageContext: args.pageContext ?? null,
    pageEntityId: args.pageEntityId ?? null,
    programId: args.programId ?? null,
    transactionId: args.transactionId ?? null,
    attachments: args.attachments ?? [],
    locale: args.locale ?? null,
    responseLength,
    tone,
    proactivity,
    opportunityId: args.opportunityId ?? null,
    inlineSections: args.inlineSections ?? [],
    revise: args.revise ?? null,
    abortSignal,
    streamHandlers,
  });

  return attachPhilTurnRuntimeMeta(
    shaped as Record<string, unknown>,
    pathDecision,
    attachmentKinds,
  );
}
