import type { PhilTaskState } from '../../types';

/**
 * Request args for a v3 dashboard turn. Reuses the tactical params the composer
 * already collects (nonprofitId, prompt, history, conversationId, clientDebugId),
 * narrowed to the fields the v3 Edge body accepts. `runtime` / `modeKey` /
 * `taskState` are forwarded so the response adapter can still surface the
 * runtime/taskState fields the UI expects (parity with `PhilV2RequestArgs`).
 */
export type PhilRequestArgs = {
  nonprofitId: string;
  prompt: string;
  history?: Array<{ role: string; content: string }>;
  conversationId?: string | null;
  clientDebugId?: string | null;
  runtime?: Record<string, unknown> | null;
  modeKey?: string | null;
  taskState?: PhilTaskState | null;
  /** Active UI locale; threaded into the v3 prompt so Phil answers in it. */
  locale?: string | null;
  /**
   * Response-length setting from Phil settings ('concise' | 'balanced' |
   * 'detailed'); threaded into the v3 body so the edge dials the answer budget.
   */
  responseLength?: string | null;
  /** Phil AI tone setting; bounded again at the edge before it reaches a prompt. */
  tone?: string | null;
  /** Phil AI proactivity setting; governs what Phil volunteers, never what it may do. */
  proactivity?: string | null;
  /**
   * The dock's hosting window root mode key ('grants'), or null outside a
   * hosted dock; threaded into the v3 body so Phil can situate "here" /
   * "this page". The Edge sanitizes it against the workspace atlas.
   */
  pageContext?: string | null;
  /**
   * The id of the record open in that window (`grants:<id>` -> `<id>`), or
   * null; threaded into the v3 body for entity deixis ("this one"). The Edge
   * sanitizes it to an opaque pointer.
   */
  pageEntityId?: string | null;
  /**
   * The program whose workspace this turn was sent from, or null. Unlike
   * `pageEntityId` (an opaque deixis pointer) this is a read scope: it lets the
   * Edge offer the per-program read verbs against exactly this program.
   */
  programId?: string | null;
  /** Money row bound to this turn (Spending Inbox handoff). Pointer only. */
  transactionId?: string | null;
  /**
   * Uploaded attachment references for this turn ({ kind, mediaType, storagePath }).
   * The Edge validates each against the nonprofit prefix + allowlist, mints a signed
   * URL, and feeds the model the image/document.
   */
  attachments?: Array<{ kind: string; mediaType: string; storagePath: string }>;
  /**
   * The grant opportunity this turn is anchored to. The grant writing surface
   * supplies it so `grant_draft` has something to ground against; without it the
   * skill refuses (and says so). Distinct from the application id.
   */
  opportunityId?: string | null;
  /**
   * Explicit sections to draft ({ id, text, section? }). The writing surface names
   * the deliverable the user has open, so drafting does not depend on the funder's
   * parsed clarification questions (a different set entirely).
   */
  inlineSections?: Array<{ id: string; text: string; section?: string }>;
  /** A revise of one section (the draft on the sheet plus what to change). */
  revise?: { sectionId: string; priorText: string; instruction: string } | null;
};
