/**
 * Phil flag_draft typed io + pure extraction (Edge / Deno runtime).
 *
 * Pure module per the `<skill>.io.ts` pattern: no I/O, no provider, no DB, no
 * `any`. The four words (FLAG_IT_PROGRAM.md section 5), the line cap the row
 * check enforces, the intent predicate, the line and severity extraction, the
 * evidence the turn carries, and the fail-closed decode of a staged draftAction.
 * Every rule is a DOMAIN fact, never a fact about the model. The line is DRAWN
 * from the reporter's words, never invented, and passes the edge error scrubber.
 */

import { scrubEdgeText } from '../../edgeErrorScrub.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { AwareHistoryTurn } from '../agent/types.ts';
import { leadingSlashToken } from './workspace.ts';

/** The four codes, exactly as `bug_reports_severity_check` lists them. */
export type FlagSeverity = 'stuck' | 'workaround' | 'small' | 'idea';

export const FLAG_SEVERITIES: readonly FlagSeverity[] = ['stuck', 'workaround', 'small', 'idea'];

/** The four words, exactly as the reporter reads them on the sheet. */
export const FLAG_SEVERITY_LABELS: Readonly<Record<FlagSeverity, string>> = {
  stuck: "I'm stuck",
  workaround: 'I can work around it',
  small: 'Small thing',
  idea: 'An idea',
};

/** True when `value` is one of the four codes. Pure; never throws. */
export function isFlagSeverity(value: unknown): value is FlagSeverity {
  return typeof value === 'string' && (FLAG_SEVERITIES as readonly string[]).includes(value);
}

/**
 * The severity by its code, or by its word exactly as the card's select renders
 * it (the client hands the field back as it was shown). Closed either way. Pure.
 */
function flagSeverityFromWord(value: unknown): FlagSeverity | null {
  if (isFlagSeverity(value)) return value;
  if (typeof value !== 'string') return null;
  const word = value.trim();
  return FLAG_SEVERITIES.find((code) => FLAG_SEVERITY_LABELS[code] === word) ?? null;
}

/** `bug_reports_line_check`: 1 to 500 characters after trimming. */
export const FLAG_LINE_MAX = 500;
/** The draftAction and card kind, and the slash token the contract claims. */
export const FLAG_DRAFT_KIND = 'flag_draft';
export const FLAG_SLASH = 'flag';

/**
 * Evidence keys: the five the T421 row contract names, plus the three Phil holds
 * (the conversation, the channel, who attached it). A key the turn did not carry
 * stays absent, never a guess.
 */
// prettier-ignore
export const FLAG_EVIDENCE_KEYS = [
  'page', 'route', 'release', 'correlation_id', 'sentry_event_id',
  'conversation_id', 'channel', 'source',
] as const;
export type FlagEvidenceKey = (typeof FLAG_EVIDENCE_KEYS)[number];
export type FlagEvidence = Partial<Record<FlagEvidenceKey, string>>;

/** Bound on one evidence value. */
const EVIDENCE_VALUE_MAX = 300;

/** What Phil writes in `evidence.source` so a flag it drafted is tellable. */
export const FLAG_EVIDENCE_SOURCE = 'phil_flag_draft';

const EM_DASH = String.fromCharCode(0x2014);

/** Collapse whitespace, drop em dashes, scrub identifiers. Unbounded. Pure. */
function cleanUnbounded(value: string): string {
  const noDash = value.includes(EM_DASH) ? value.split(EM_DASH).join(', ') : value;
  return scrubEdgeText(noDash).replace(/\s+/g, ' ').trim();
}

/** `cleanUnbounded`, then cut at `max`. Pure. */
function cleanText(value: string, max: number): string {
  const collapsed = cleanUnbounded(value);
  return collapsed.length > max ? collapsed.slice(0, max).trim() : collapsed;
}

/** The reporter's line: scrubbed, whitespace-collapsed, cut at 500 chars. Pure. */
export function scrubFlagLine(value: string): string {
  return cleanText(value, FLAG_LINE_MAX);
}

/**
 * A line the person CONFIRMED: scrubbed the same way, but an over-cap line is
 * refused rather than cut (the sheet enforces the cap; a longer one did not
 * come from it). Pure.
 */
function confirmedLine(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = cleanUnbounded(value);
  return clean.length === 0 || clean.length > FLAG_LINE_MAX ? null : clean;
}

/**
 * Keep only known evidence keys with non-empty string values, scrubbed and
 * bounded; anything else is dropped, so a tampered approval body cannot smuggle
 * a value into the row. `source` is always Phil's own marker: it is what makes a
 * flag Phil drafted tellable from a sheet flag, so no caller may set it. Pure.
 */
export function sanitizeFlagEvidence(raw: unknown): FlagEvidence {
  const out: FlagEvidence = { source: FLAG_EVIDENCE_SOURCE };
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  const source = raw as Record<string, unknown>;
  for (const key of FLAG_EVIDENCE_KEYS) {
    if (key === 'source') continue;
    const value = source[key];
    if (typeof value !== 'string') continue;
    const clean = cleanText(value, EVIDENCE_VALUE_MAX);
    if (clean.length > 0) out[key] = clean;
  }
  return out;
}

/** An explicit ask to flag: the person named the act. */
const FLAG_CUE_RE =
  /\b(?:flag (?:this|it|that)|report (?:a|this|the) bug|report (?:this|it) as a bug|file a bug|bug report|log a bug|(?:this|that|it) is a bug|there(?:'s| is) a bug|found a bug)\b/i;

/**
 * A described failure in the workspace, in ordinary words. Deliberately NOT: a
 * record that "broke", a data question about what "is missing", a typo or a
 * "quick fix" (edit requests in a grant-writing product), or "an error" in a
 * filing. Those belong to the skills registered after this one.
 */
const FAILURE_CUE_RE =
  /\b(?:will not|won'?t|does ?n'?t|does not|did ?n'?t|did not|is ?n'?t|is not|are ?n'?t|are not|can ?n'?t|cannot|can not)\s+(?:load|loading|work|working|open|opening|save|saving|submit|render|show|update|refresh|sync|send|print|export|download|upload|log ?in|sign ?in)\b|\bnot (?:loading|working|saving|opening|responding)\b|\b(?:is|are|looks|seems) broken\b|\bbroke\b(?![^.!?]*\brecord)|\b(?:keeps|kept) (?:crashing|failing|freezing|spinning|logging me out)\b|\bcrash(?:ed|es|ing)?\b|\b(?:this|that) error\b|\ban error (?:appear|pop|came|come|show|message|when|saying|says|on)|\berror (?:message|when|on the|on my|page|screen|saying|says)\b|\b(?:getting|got|seeing|see|shows?|showing|throws?|threw|hit|hitting) (?:an? )?(?:error|500|404|403)\b|\bblank (?:page|screen)\b|\b(?:page|screen|tab|table|list|chart) is blank\b|\bnothing happens\b|\b(?:hangs|hanging|froze|freezes|frozen|stuck on|spins forever|spinning forever)\b|\b(?:disappeared|vanished|went missing)\b|\b(?:button|page|tab|menu|link|field|card|chart|table|section|export|toggle|option)s? (?:is|are) missing\b|\bwrong (?:number|total|amount|name|date|page)\b/i;

/** "Small thing" and its kin, said in so many words. */
const SMALL_CUE_RE = /\b(?:small|minor|tiny|little|quick) (?:thing|bug|issue|nit|glitch|typo)\b/i;

/** An idea, said in so many words: a leading "idea:" or a feature ask. */
const IDEA_CUE_RE =
  /^\s*(?:an\s+)?(?:idea|suggestion|feature request|wish)\s*[:,-]|\bfeature request\b|\bit would be (?:nice|great|helpful) if\b|\bi wish (?:i|we) could\b|\bwould love to be able to\b/i;

/** Stuck or blocked, said in so many words. */
const STUCK_CUE_RE = /\b(?:stuck|blocked|blocking|blocker)\b/i;

/**
 * True when the message is a flag: a `/flag` token, an explicit ask, a described
 * failure, a small thing, or an idea. A question about the data falls through.
 */
export function matchesFlagIntent(text: string): boolean {
  if (leadingSlashToken(text) === FLAG_SLASH) return true;
  return (
    FLAG_CUE_RE.test(text) ||
    FAILURE_CUE_RE.test(text) ||
    SMALL_CUE_RE.test(text) ||
    IDEA_CUE_RE.test(text)
  );
}

/** Default "I can work around it"; stuck or blocked maps to stuck; small and idea only when said. */
export function guessFlagSeverity(text: string): FlagSeverity {
  if (STUCK_CUE_RE.test(text)) return 'stuck';
  if (SMALL_CUE_RE.test(text)) return 'small';
  if (IDEA_CUE_RE.test(text)) return 'idea';
  return 'workaround';
}

/** Courtesy or address a command to Phil may wear ("Phil, could you please ..."). */
const WRAP = String.raw`(?:(?:(?:hey|hi)\s+)?phil[,:!]?\s*|please\s+|(?:can|could|would|will)\s+you\s+)*`;
/** The commands to Phil, in so many words. */
const COMMAND = String.raw`(?:\/flag|flag\s+(?:this|it|that)|report\s+(?:a|this|the)\s+bug|report\s+(?:this|it)\s+as\s+a\s+bug|file\s+a\s+bug|bug\s+report|log\s+a\s+bug)`;
/** A cue that names a bug without describing it ("this is a bug", "found a bug"). */
const BARE_CUE = String.raw`(?:(?:this|that|it)\s+is\s+a\s+bug|there(?:'s|\s+is)\s+a\s+bug|found\s+a\s+bug)`;
const re = (source: string): RegExp => new RegExp(source, 'i');
/** The command at the front ("can you flag this:"), at the end ("Phil, flag it?"), or alone. */
const LEADING_COMMAND_RE = re(String.raw`^\s*${WRAP}${COMMAND}\s*[:,.!?-]?\s*`);
const TRAILING_COMMAND_RE = re(String.raw`[\s,;:.!-]*${WRAP}${COMMAND}[.!?]*\s*$`);
const COMMAND_ONLY_RE = re(String.raw`^\s*${WRAP}(?:${COMMAND}|${BARE_CUE})[\s.!?,]*$`);

/**
 * The reporter's line, drawn from what they said: the message with the command
 * to Phil removed from either end (a message that is only the command has no
 * line of its own), else their most recent prior turn, else '' (the skill then
 * asks). Never invents. Pure.
 */
export function extractFlagLine(text: string, history: readonly AwareHistoryTurn[] = []): string {
  const own = COMMAND_ONLY_RE.test(text)
    ? ''
    : scrubFlagLine(text.replace(LEADING_COMMAND_RE, '').replace(TRAILING_COMMAND_RE, ''));
  if (own.length > 0) return own;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const turn = history[i];
    if (turn.role !== 'user') continue;
    const prior = scrubFlagLine(turn.text);
    if (prior.length > 0) return prior;
  }
  return '';
}

/** A string field of the turn context, or null. */
function readContextString(extra: Record<string, unknown> | undefined, key: string): string | null {
  const value = extra?.[key];
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

/**
 * The evidence the turn already carries: the hosting page (`pageContext`), the
 * route, release and correlation id when the ingress forwarded them, the
 * conversation id and the channel. Nothing is fabricated. Pure.
 */
export function collectTurnEvidence(args: {
  extra: Record<string, unknown> | undefined;
  runId: string | null;
  channel: string;
}): FlagEvidence {
  const raw: Record<string, unknown> = {
    page: readContextString(args.extra, 'pageContext'),
    route: readContextString(args.extra, 'route'),
    release: readContextString(args.extra, 'release'),
    correlation_id: readContextString(args.extra, 'correlationId'),
    conversation_id: args.runId,
    channel: args.channel,
  };
  return sanitizeFlagEvidence(raw);
}

/** What the person confirmed on the card, threaded on `ctx.extra.flagConfirmed`. */
export interface FlagDraftConfirmedInput {
  line: string;
  severity: FlagSeverity;
  evidence: FlagEvidence;
  creditOptIn: boolean;
}

/** True when the caller supplied a confirmation at all, valid or not. */
export function confirmedFlagWasSupplied(extra: Record<string, unknown> | undefined): boolean {
  const raw = extra?.flagConfirmed;
  return typeof raw === 'object' && raw !== null;
}

/**
 * Read the human-confirmed fields. Fail-closed: a missing or over-cap line, or
 * a severity outside the four codes and their four words, returns null. Credit
 * defaults to no name.
 */
export function readConfirmedFlag(
  extra: Record<string, unknown> | undefined,
): FlagDraftConfirmedInput | null {
  const raw = extra?.flagConfirmed;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const line = confirmedLine(input.line);
  if (line === null) return null;
  const severity = flagSeverityFromWord(input.severity);
  if (severity === null) return null;
  return {
    line,
    severity,
    evidence: sanitizeFlagEvidence(input.evidence),
    creditOptIn: input.creditOptIn === true,
  };
}

/** What the port inserts. The reporter is NOT here: the port stamps the actor. */
export interface FlagDraftWritePayload {
  nonprofitId: string;
  runId: string;
  severity: FlagSeverity;
  line: string;
  evidence: FlagEvidence;
  creditOptIn: boolean;
}

/** The two button labels the card and the staged action carry. */
export const FLAG_APPROVE_LABEL = 'Approve & flag it';
export const FLAG_REJECT_LABEL = 'Reject';

/** Encode the payload onto the bounded `draftAction` mirror. Pure. */
export function payloadToFlagDraftAction(payload: FlagDraftWritePayload): Record<string, unknown> {
  return {
    kind: FLAG_DRAFT_KIND,
    payload: { ...payload, evidence: { ...payload.evidence } },
    severityLabel: FLAG_SEVERITY_LABELS[payload.severity],
    primaryLabel: FLAG_APPROVE_LABEL,
    secondaryLabel: FLAG_REJECT_LABEL,
  };
}

/**
 * Decode a staged draftAction back into a write payload. Fail-closed: a wrong
 * kind, an empty or over-cap line, a fifth severity, or another organization
 * than the session's returns null and nothing writes. Pure.
 */
export function draftActionToFlagPayload(
  draftAction: Record<string, unknown> | null | undefined,
  sessionNonprofitId: string,
): FlagDraftWritePayload | null {
  if (!draftAction || draftAction.kind !== FLAG_DRAFT_KIND) return null;
  const payload = draftAction.payload;
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return null;
  const p = payload as Record<string, unknown>;
  if (typeof p.nonprofitId !== 'string' || p.nonprofitId !== sessionNonprofitId) return null;
  const line = confirmedLine(p.line);
  if (line === null) return null;
  if (!isFlagSeverity(p.severity)) return null;
  return {
    nonprofitId: p.nonprofitId,
    runId: typeof p.runId === 'string' ? p.runId : '',
    severity: p.severity,
    line,
    evidence: sanitizeFlagEvidence(p.evidence),
    creditOptIn: p.creditOptIn === true,
  };
}

/** The `user` citation: the line is grounded in the reporter's own turn. */
export function flagUserCitation(sessionId: string, messageId: string): PhilV3Citation {
  return { kind: 'user', sessionId, messageId };
}

/** The copy: the ask, the two refusals, and the receipt the sheet also shows. */
export const FLAG_ASK_LINE_TEXT =
  'What happened? One line in your own words is enough, and I will attach the page for you.';
export const FLAG_INVALID_CONFIRM_TEXT =
  'I could not send that flag: the line must be 1 to 500 characters and the severity one of the four words.';
export const FLAG_REFUSED_TEXT =
  'I could not send that flag: the draft is incomplete. Try again from the page where it happened.';
export const FLAG_RECEIPT_TEXT = 'Received. We will write to you at each step.';

/** The staged result line. Asserts nothing the card does not already carry. */
export function renderFlagStagedText(severity: FlagSeverity): string {
  return (
    `Here is the flag in your words, marked "${FLAG_SEVERITY_LABELS[severity]}". ` +
    'Edit the line or the severity if I read it wrong, then approve and it goes to the team. ' +
    'Nothing is sent until you do.'
  );
}

/** The first block of a uuid, enough to say the flag out loud. */
export function flagShortId(id: string): string {
  return id.split('-')[0] ?? id;
}
