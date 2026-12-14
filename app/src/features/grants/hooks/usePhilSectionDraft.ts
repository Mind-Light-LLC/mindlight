/**
 * usePhilSectionDraft — Phil-assisted draft generation for a grant section.
 *
 * Calls Phil via the phil feature barrel (runPhilDashboardTacticalTurn).
 * Returns the draft, its numbered sources, the session phase, and the live
 * progress line the runtime reports while the turn is open.
 *
 * Phil integration rule: import only through the @/features/phil barrel.
 * The full executeSend pipeline is for interactive chat; for one-shot grant
 * drafting we call the tactical turn directly with a minimal context object.
 *
 * Streaming, honestly: the `grant_draft` skill drafts each section whole (JSON
 * mode, a cite-or-strip loop), so no token deltas carry the prose. What DOES
 * stream is progress (plan / step / tool frames), and that is what `progress`
 * relays. The draft itself lands once, grounded; the sheet reveals it.
 *
 * Revise is the same governed turn with the draft on the sheet and one
 * instruction attached (`revise` on the request). The skill starts from that
 * draft, and every sentence of the result still has to cite a source.
 */

import { useCallback, useRef, useState } from 'react';
import { runPhilDashboardTacticalTurn } from '@/features/phil';
import {
  numberCitations,
  progressLabel,
  type PhilDraftMark,
  type PhilDraftPhase,
} from './philDraftSession';

export interface PhilCitation {
  label: string;
  snippet: string;
  /** The typed citation off the envelope, kept so the rail can match it by row. */
  raw?: unknown;
}

export interface UsePhilSectionDraftResult {
  draft: string;
  citations: PhilCitation[];
  /** `citations`, de-duplicated and numbered; the sheet and the rail share these. */
  marks: PhilDraftMark[];
  isDrafting: boolean;
  /** True while a revise of the draft on the sheet is in flight. */
  isRevising: boolean;
  error: string | null;
  phase: PhilDraftPhase;
  /** The runtime's latest progress line while the turn is open, else null. */
  progress: string | null;
  /** The section this session belongs to; null before the first draft. */
  sectionId: string | null;
  generateDraft: (context: PhilSectionDraftContext) => Promise<void>;
  /**
   * Ask Phil to change the draft on the sheet. `passage` narrows the ask to one
   * selected span; without it the instruction applies to the whole section.
   */
  revise: (instruction: string, passage?: string | null) => Promise<void>;
  /** Re-run the last request (the same section, the same context). */
  retry: () => Promise<void>;
  clearDraft: () => void;
}

export interface PhilSectionDraftContext {
  nonprofitId: string;
  sectionTitle: string;
  questionText: string;
  applicationName?: string;
  funderName?: string;
  /**
   * The grant OPPORTUNITY id this application is linked to
   * (`nonprofit_grant_applications.grant_opportunity_id`), not the application id.
   * Without it Phil has no grant in context and refuses the draft, saying so.
   */
  opportunityId?: string | null;
  /**
   * The id of the section row being drafted. It keys the section Phil answers, so
   * the draft comes back for the deliverable the user actually has open.
   */
  sectionId?: string | null;
}

interface ReviseRequest {
  sectionId: string;
  priorText: string;
  instruction: string;
}

function buildSectionPrompt(ctx: PhilSectionDraftContext, revise: ReviseRequest | null): string {
  const lines: string[] = [
    revise
      ? `Revise the draft for this grant application section.`
      : `You are helping draft a grant application section.`,
    ``,
    `Section: ${ctx.sectionTitle}`,
  ];
  if (ctx.questionText) lines.push(`Prompt: ${ctx.questionText}`);
  if (ctx.applicationName) lines.push(`Grant: ${ctx.applicationName}`);
  if (ctx.funderName) lines.push(`Funder: ${ctx.funderName}`);
  lines.push(
    ``,
    revise
      ? `Change only what the instruction asks for and keep the rest. Return only the draft text.`
      : `Write a clear, compelling draft for this section using the organization's mission,`,
  );
  if (!revise) {
    lines.push(
      `programs, and impact data. Be specific, evidence-based, and align to the funder's`,
      `stated priorities where visible. Return only the draft text.`,
    );
  }
  return lines.join('\n');
}

/** The instruction the edge receives for a passage-level ask. */
export function passageInstruction(
  instruction: string,
  passage: string | null | undefined,
): string {
  const p = (passage ?? '').trim();
  if (!p) return instruction.trim();
  return `Rewrite only this passage: "${p}". ${instruction.trim()} Keep every other sentence exactly as it is.`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function extractCitations(response: Record<string, unknown>): PhilCitation[] {
  // The Phil tactical shape puts mapped citations on `envelope.message.sourceCitations`
  // ({ citationId, label, sourceClass, raw }). The looser shapes below are kept as
  // fallbacks so any other producer still renders.
  const envelope = asRecord(response?.envelope);
  const envMessage = asRecord(envelope?.message);
  const raw = envMessage?.sourceCitations ?? envelope?.citations ?? response?.citations;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is Record<string, unknown> => typeof c === 'object' && c !== null)
    .map((c) => {
      const inner = asRecord(c.raw);
      return {
        label: String(c.label ?? c.source ?? inner?.label ?? ''),
        snippet: String(c.snippet ?? c.text ?? inner?.snippet ?? ''),
        raw: inner ?? c,
      };
    })
    .filter((c) => c.label || c.snippet);
}

function extractDraftText(response: Record<string, unknown>): string {
  // The Phil tactical shape carries the answer at `envelope.message.text`. Reading
  // only the older `answer` / `content` keys silently rendered an empty panel on
  // every real turn, which is how a refusal became indistinguishable from a
  // success that produced nothing.
  const envelope = asRecord(response?.envelope);
  const envMessage = asRecord(envelope?.message);
  const candidates = [envMessage?.text, envelope?.answer, response?.answer, response?.content];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  return '';
}

/** The `draftAction` mirror `grant_draft` stages for its governed write. */
const GRANT_DRAFT_ACTION_KIND = 'grant_draft';

/**
 * What a `grant_draft` envelope holds for ONE section.
 *   - `content`    : the prose the skill grounded and wrote for this section.
 *   - `ungrounded` : this IS a grant_draft turn, but it carries no answer for
 *                    this section, so the skill dropped it for want of a source.
 *   - `null`       : not a grant_draft turn; the caller reads `message.text`.
 */
type GrantDraftSection = { kind: 'content'; content: string } | { kind: 'ungrounded' } | null;

/**
 * Read the drafted prose for one section out of the turn's `draftAction`.
 * `grant_draft` is a WRITE skill, so `envelope.message.text` is its result line
 * and the prose lives on `artifacts.draftAction.payload.questionAnswers[id]`.
 */
function readGrantDraftSection(
  response: Record<string, unknown>,
  sectionId: string,
): GrantDraftSection {
  const envelope = asRecord(response?.envelope);
  const draftAction = asRecord(asRecord(envelope?.artifacts)?.draftAction);
  if (!draftAction || draftAction.kind !== GRANT_DRAFT_ACTION_KIND) return null;
  const answers = asRecord(asRecord(draftAction.payload)?.questionAnswers);
  const answer = answers && sectionId ? asRecord(answers[sectionId]) : null;
  const content = answer?.content;
  if (typeof content === 'string' && content.trim()) {
    return { kind: 'content', content: content.trim() };
  }
  return { kind: 'ungrounded' };
}

/**
 * Statuses where Phil declined rather than answered. The turn's text is a refusal
 * that names its own cause, so it belongs in the error slot.
 */
const REFUSAL_STATUSES = new Set(['abstained', 'blocked', 'clarify']);

function extractRefusal(response: Record<string, unknown>): string | null {
  const status = response?.status;
  if (typeof status !== 'string' || !REFUSAL_STATUSES.has(status)) return null;
  const text = extractDraftText(response);
  return text || 'Phil could not draft this section and did not say why. Please try again.';
}

type Settled = { draft: string; citations: PhilCitation[]; error: string | null };

export function usePhilSectionDraft(): UsePhilSectionDraftResult {
  const [draft, setDraft] = useState('');
  const [citations, setCitations] = useState<PhilCitation[]>([]);
  const [marks, setMarks] = useState<PhilDraftMark[]>([]);
  const [isDrafting, setIsDrafting] = useState(false);
  const [isRevising, setIsRevising] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<PhilDraftPhase>('rest');
  const [progress, setProgress] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const lastContext = useRef<PhilSectionDraftContext | null>(null);
  const draftRef = useRef('');

  const settle = useCallback((next: Settled) => {
    draftRef.current = next.draft;
    setDraft(next.draft);
    setCitations(next.citations);
    setMarks(numberCitations(next.citations));
    setError(next.error);
    setPhase(next.error ? 'need' : 'ready');
  }, []);

  /**
   * One governed turn. A revise keeps the current draft on the sheet while the
   * turn runs; a refusal on a revise keeps that draft too, with Phil's reason.
   */
  const runTurn = useCallback(
    async (ctx: PhilSectionDraftContext, revise: ReviseRequest | null) => {
      lastContext.current = ctx;
      const keep = revise ? { draft: draftRef.current, citations } : null;
      setIsDrafting(true);
      setIsRevising(Boolean(revise));
      setError(null);
      setProgress(null);
      setPhase('reading');
      setSectionId(ctx.sectionId?.trim() || null);

      try {
        const sectionKey = ctx.sectionId?.trim() ?? '';
        const inlineSections =
          sectionKey && ctx.questionText.trim()
            ? [{ id: sectionKey, text: ctx.questionText, section: ctx.sectionTitle }]
            : [];
        const response = (await runPhilDashboardTacticalTurn({
          nonprofitId: ctx.nonprofitId,
          userMessage: buildSectionPrompt(ctx, revise),
          historyForTactical: [],
          assistantRuntime: null,
          activeConversationId: null,
          sentAttachment: null,
          philSettings: {},
          modeKey: 'phil',
          opportunityId: ctx.opportunityId ?? null,
          inlineSections,
          revise,
          streamHandlers: {
            onProgressFrame: (frame) => {
              const line = progressLabel(frame);
              if (line) setProgress(line);
              setPhase('writing');
            },
          },
        })) as Record<string, unknown>;

        const refusal = extractRefusal(response);
        if (refusal) {
          settle({ draft: keep?.draft ?? '', citations: keep?.citations ?? [], error: refusal });
          return;
        }
        const sectionDraft = readGrantDraftSection(response, sectionKey);
        if (sectionDraft?.kind === 'ungrounded') {
          settle({
            draft: keep?.draft ?? '',
            citations: keep?.citations ?? [],
            error:
              extractDraftText(response) ||
              'Phil had no cited source to ground this section. Add the missing program or outcome detail, then try again.',
          });
          return;
        }
        const draftText =
          sectionDraft?.kind === 'content' ? sectionDraft.content : extractDraftText(response);
        settle({ draft: draftText, citations: extractCitations(response), error: null });
      } catch (err) {
        settle({
          draft: keep?.draft ?? '',
          citations: keep?.citations ?? [],
          error:
            err instanceof Error
              ? err.message
              : 'Phil could not generate a draft. Please try again.',
        });
      } finally {
        setIsDrafting(false);
        setIsRevising(false);
        setProgress(null);
      }
    },
    [settle, citations],
  );

  const generateDraft = useCallback(
    (ctx: PhilSectionDraftContext) => runTurn(ctx, null),
    [runTurn],
  );

  const revise = useCallback(
    async (instruction: string, passage?: string | null) => {
      const ctx = lastContext.current;
      const priorText = draftRef.current;
      const key = ctx?.sectionId?.trim() ?? '';
      if (!ctx || !priorText || !key || !instruction.trim()) return;
      await runTurn(ctx, {
        sectionId: key,
        priorText,
        instruction: passageInstruction(instruction, passage),
      });
    },
    [runTurn],
  );

  const retry = useCallback(async () => {
    if (lastContext.current) await runTurn(lastContext.current, null);
  }, [runTurn]);

  const clearDraft = useCallback(() => {
    draftRef.current = '';
    setDraft('');
    setCitations([]);
    setMarks([]);
    setError(null);
    setPhase('rest');
    setProgress(null);
    setSectionId(null);
  }, []);

  return {
    draft,
    citations,
    marks,
    isDrafting,
    isRevising,
    error,
    phase,
    progress,
    sectionId,
    generateDraft,
    revise,
    retry,
    clearDraft,
  };
}
