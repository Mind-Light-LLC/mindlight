/** Prior-turn window relayed to phil (the Edge re-bounds to its own cap). */
export const TACTICAL_HISTORY_MAX_MESSAGES = 20;

interface TacticalHistoryAttachmentLike {
  name?: unknown;
  workspaceFileId?: unknown;
}

/** The loose message row shape both `PhilMessage` and `PhilSendMessageRow` satisfy. */
interface TacticalHistorySourceRow {
  role?: string;
  content?: unknown;
  attachment?: TacticalHistoryAttachmentLike | null;
  workspaceFileId?: unknown;
}

function buildAttachmentMarker(row: TacticalHistorySourceRow): string | null {
  const attachment = row.attachment && typeof row.attachment === 'object' ? row.attachment : null;
  const fileName =
    attachment && typeof attachment.name === 'string' && attachment.name.trim().length > 0
      ? attachment.name.trim()
      : null;
  const workspaceFileId =
    typeof row.workspaceFileId === 'string' && row.workspaceFileId.trim().length > 0
      ? row.workspaceFileId.trim()
      : attachment &&
          typeof attachment.workspaceFileId === 'string' &&
          attachment.workspaceFileId.trim().length > 0
        ? attachment.workspaceFileId.trim()
        : null;

  if (fileName && workspaceFileId) {
    return `[Attached file: ${fileName} (workspaceFileId: ${workspaceFileId})]`;
  }
  if (fileName) {
    return `[Attached file: ${fileName}]`;
  }
  if (workspaceFileId) {
    return `[Attached file (workspaceFileId: ${workspaceFileId})]`;
  }
  return null;
}

function formatTacticalHistoryRowContent(row: TacticalHistorySourceRow): string {
  const prose = typeof row.content === 'string' ? row.content : '';
  const marker = buildAttachmentMarker(row);
  if (!marker || prose.includes('[Attached file')) {
    return prose;
  }
  if (prose.trim().length === 0) {
    return marker;
  }
  return `${prose}\n${marker}`;
}

/**
 * Build the conversation history relayed with a tactical turn. Keeps every
 * user / assistant message that carries non-empty text or an attachment marker,
 * including typed assistant messages (cards, artifacts): their prose is real
 * conversation context even though their payloads stay client-side. Streaming
 * placeholders and payload-only rows have no text and drop out naturally.
 */
export function buildTacticalHistory(
  messages: TacticalHistorySourceRow[],
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const formatted: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const row of messages) {
    if (row.role !== 'user' && row.role !== 'assistant') continue;
    const content = formatTacticalHistoryRowContent(row);
    if (content.trim().length === 0) continue;
    formatted.push({ role: row.role, content });
  }
  return formatted.slice(-TACTICAL_HISTORY_MAX_MESSAGES);
}
