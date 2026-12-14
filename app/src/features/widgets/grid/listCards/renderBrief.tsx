/**
 * Parses `**bold**` spans in a workspace blueprint intro sentence into React nodes
 * for the `WorkspaceCardPage` brief slot.
 */
import { Fragment, type ReactNode } from 'react';

const BOLD_SPAN_RE = /\*\*([^*]+)\*\*/g;

export function renderBrief(text: string): ReactNode {
  if (!text) return null;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  BOLD_SPAN_RE.lastIndex = 0;

  while ((match = BOLD_SPAN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(<Fragment key={`t-${lastIndex}`}>{text.slice(lastIndex, match.index)}</Fragment>);
    }
    parts.push(<b key={`b-${match.index}`}>{match[1]}</b>);
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex === 0) return text;
  if (lastIndex < text.length) {
    parts.push(<Fragment key={`t-${lastIndex}`}>{text.slice(lastIndex)}</Fragment>);
  }
  return parts;
}
