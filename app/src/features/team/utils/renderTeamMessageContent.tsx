import React from 'react';

const MENTION_HIGHLIGHT = /@(\w+)/g;

/** Render message body with highlighted @mentions. */
export function renderTeamMessageContent(content: string): React.ReactNode {
  if (!content) return null;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const pattern = new RegExp(MENTION_HIGHLIGHT.source, 'g');

  while ((match = pattern.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push(content.slice(lastIndex, match.index));
    }
    parts.push(
      <span
        key={`${match.index}-${match[1]}`}
        style={{
          color: 'var(--team-accent, #6366f1)',
          fontWeight: 700,
          background: 'rgba(99, 102, 241, 0.08)',
          borderRadius: '4px',
          padding: '0 0.15rem',
        }}
      >
        @{match[1]}
      </span>,
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) parts.push(content.slice(lastIndex));
  return parts.length === 1 ? parts[0] : parts;
}
