import { NEW_CONVERSATION_PLACEHOLDER_TITLE } from '../constants/conversationTitles';
import { PHIL_MANIFEST_JOBS } from '../runtime/philManifest.generated';

export const MAX_FIRST_ACTION_TITLE_CHARS = 38 as const;

export interface FirstConversationActionInput {
  readonly userMessage?: string | null;
  readonly sourceContext?: Record<string, unknown> | null;
  readonly attachmentName?: string | null;
  readonly approverNames?: readonly string[] | null;
}

const SLASH_COMMAND_LABELS: Record<string, string> = Object.fromEntries(
  PHIL_MANIFEST_JOBS.map((job) => [job.id, job.label]),
);

const GREETING_LEAD_RE =
  /^(?:hi(?:\s+phil|\s+there)?|hello(?:\s+phil|\s+there)?|hey(?:\s+phil|\s+there)?|good\s+(?:morning|afternoon|evening)|morning|yo|phil|ok\s+phil|okay\s+phil|dear\s+phil)(?:[\s,;.!?]+)/i;

const HELPER_LEAD_RE =
  /^(?:could\s+you(?:\s+please)?|can\s+you(?:\s+please)?|would\s+you\s+mind(?:\s+please)?|please|i\s+was\s+wondering\s+if\s+you\s+could|can\s+you\s+help\s+me\s+with|can\s+you\s+help\s+me|help\s+me\s+with|help\s+me)(?:\s+to)?(?:\s+)/i;

const CONNECTOR_RECORDS_RE =
  /\b(?:import\s+or\s+connect|connect\s+or\s+import|connect|import|sync)\s+(?:our\s+|my\s+|the\s+)?([A-Z][A-Za-z0-9.&/\s-]{1,28}?)\s+records\b/i;

const APPROVAL_ROUTE_PROMPT_RE = /^Route outbound message for approval to\s+([^.,]+)/i;

function normalizeWhitespace(raw: string): string {
  return raw
    .replace(/[\u2014\u2013]/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Clamp a conversation action title cleanly on a word boundary to `maxChars`
 * with zero trailing ellipsis so `conversationTitleLooksLikeRawPrompt` never
 * flags it as a truncated raw prompt leak.
 */
export function clampConversationActionTitle(
  raw: string,
  maxChars: number = MAX_FIRST_ACTION_TITLE_CHARS,
): string {
  const cleaned = normalizeWhitespace(raw)
    .replace(/[,;:\s]+$/, '')
    .trim();
  if (!cleaned) return NEW_CONVERSATION_PLACEHOLDER_TITLE;
  if (cleaned.length <= maxChars) return capitalizeFirst(cleaned);

  const slice = cleaned.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(' ');
  let cut = lastSpace >= 12 ? slice.slice(0, lastSpace) : slice;
  cut = cut
    .replace(/(?:[\s,;:\-(]+|\s+(?:and|or|to|for|with|in|on|of|the|a|an|our|my|into|from))+$/i, '')
    .trim();
  if (!cut) cut = slice.trim();
  return capitalizeFirst(cut);
}

function humanizeSlashCommandId(commandId: string): string {
  return commandId
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function resolveSlashCommandTitle(cleaned: string): string | null {
  const match = cleaned.match(/^[\\/]([a-z][a-z0-9_]*)\s*(.*)/i);
  if (!match) return null;

  const [, commandId, rest] = match;
  if (!commandId) return null;
  const label = SLASH_COMMAND_LABELS[commandId] ?? humanizeSlashCommandId(commandId);
  const restLine = (rest ?? '').split(/[.!?\n]/)[0]?.trim() ?? '';
  if (!restLine) return label;

  const restCore = restLine.length > 28 ? clampConversationActionTitle(restLine, 28) : restLine;
  return `${label}: ${restCore}`;
}

function stripParentheticalDetail(text: string): string {
  const idx = text.indexOf('(');
  if (idx >= 10) {
    const before = text.slice(0, idx).trim();
    if (before.length >= 10) return before;
  }
  return text;
}

/**
 * Deterministic title when the Edge auto-title is unavailable. Never copies a
 * long prompt verbatim and clamps cleanly on a word boundary <= 38 chars.
 */
export function buildFallbackConversationTitle(
  userMessage: string,
  assistantMessage?: string | null,
): string {
  let cleaned = normalizeWhitespace(String(userMessage ?? ''));

  const slashTitle = resolveSlashCommandTitle(cleaned);
  if (slashTitle) return slashTitle;

  let prevCleaned = '';
  while (cleaned !== prevCleaned) {
    prevCleaned = cleaned;
    cleaned = cleaned.replace(GREETING_LEAD_RE, '').trim();
  }
  cleaned = cleaned.replace(HELPER_LEAD_RE, '').trim();

  const firstSentence = stripParentheticalDetail(cleaned.split(/[.!?\n]/)[0]?.trim() ?? '');
  if (firstSentence.length >= 4) {
    return clampConversationActionTitle(firstSentence);
  }

  const assistantLine = normalizeWhitespace(String(assistantMessage ?? ''))
    .split(/[.!?\n]/)[0]
    ?.trim();
  if (assistantLine && assistantLine.length >= 8) {
    return clampConversationActionTitle(assistantLine);
  }

  const rawFallback = stripParentheticalDetail(
    normalizeWhitespace(String(userMessage ?? ''))
      .split(/[.!?\n]/)[0]
      ?.trim() ?? '',
  );
  if (!rawFallback) return NEW_CONVERSATION_PLACEHOLDER_TITLE;
  return clampConversationActionTitle(rawFallback);
}

/**
 * Immediate, deterministic summary of the first action taken in a conversation
 * so `PhilIslandSheetHead`, the sidebar, and the org Chats log show a real
 * title from frame 1 instead of `"New conversation"`.
 */
export function summarizeFirstConversationAction(input: FirstConversationActionInput): string {
  const rawMessage = typeof input.userMessage === 'string' ? input.userMessage : '';
  const trimmedMessage = normalizeWhitespace(rawMessage);

  const connectorIntake =
    input.sourceContext &&
    typeof input.sourceContext.connectorIntake === 'object' &&
    input.sourceContext.connectorIntake !== null &&
    !Array.isArray(input.sourceContext.connectorIntake)
      ? (input.sourceContext.connectorIntake as Record<string, unknown>)
      : null;
  const intakeName =
    typeof connectorIntake?.name === 'string' ? normalizeWhitespace(connectorIntake.name) : '';
  if (intakeName) {
    const withRecords = `Connect ${intakeName} records`;
    if (/\brecords\b/i.test(trimmedMessage) && withRecords.length <= MAX_FIRST_ACTION_TITLE_CHARS) {
      return withRecords;
    }
    return clampConversationActionTitle(`Connect ${intakeName}`);
  }

  const recordsMatch = trimmedMessage.match(CONNECTOR_RECORDS_RE);
  if (recordsMatch?.[1]) {
    const providerName = normalizeWhitespace(recordsMatch[1]);
    if (providerName) {
      return clampConversationActionTitle(`Connect ${providerName} records`);
    }
  }

  const attachmentName =
    typeof input.attachmentName === 'string' ? normalizeWhitespace(input.attachmentName) : '';
  if ((!trimmedMessage || trimmedMessage === 'Uploaded a file.') && attachmentName) {
    const verb = /\.(csv|xlsx?|tsv)$/i.test(attachmentName) ? 'Import' : 'Review';
    return clampConversationActionTitle(`${verb} ${attachmentName}`);
  }

  const firstApprover =
    Array.isArray(input.approverNames) && typeof input.approverNames[0] === 'string'
      ? normalizeWhitespace(input.approverNames[0])
      : '';
  if (
    firstApprover &&
    (!trimmedMessage || trimmedMessage.startsWith('Route outbound message for approval'))
  ) {
    return clampConversationActionTitle(`Approval: ${firstApprover}`);
  }

  const approvalMatch = trimmedMessage.match(APPROVAL_ROUTE_PROMPT_RE);
  if (approvalMatch?.[1]) {
    return clampConversationActionTitle(`Approval: ${normalizeWhitespace(approvalMatch[1])}`);
  }

  if (!trimmedMessage) return NEW_CONVERSATION_PLACEHOLDER_TITLE;
  return buildFallbackConversationTitle(trimmedMessage);
}
