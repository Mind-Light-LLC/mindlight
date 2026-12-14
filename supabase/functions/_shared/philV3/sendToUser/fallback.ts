/**
 * Plain-text fallback for a `send_to_user` message (pure). Text and email
 * cannot draw a table or a card, so every block kind becomes a few honest
 * lines, and every rendering ends with a link back to the thread where the
 * full thing lives. A kind with no text form (a composed surface, an entity
 * chip, a future kind) says so and points at the thread instead of guessing.
 *
 * A secure input request renders as "open the thread to enter it securely":
 * the request carries no value, and this renderer has nowhere to print one.
 *
 * No I/O, no `any`, no em dashes.
 */

import type { PhilBlock } from '../blocks.io.ts';
import type { SendToUserMessage } from './types.ts';

/** The only origin a link may point at (AGENTS.md: mindlight.studio only). */
export const APP_ORIGIN = 'https://mindlight.studio';

export const FALLBACK_CAPS = {
  tableRowsMax: 5,
  documentExcerptMax: 600,
  totalMax: 3000,
} as const;

/** The absolute link to a thread path. A path that is not app-relative falls back to the dashboard. */
export function threadLink(threadPath: string): string {
  const path = threadPath.trim();
  const safe = path.startsWith('/') && !path.startsWith('//') ? path : '/dashboard';
  return `${APP_ORIGIN}${safe}`;
}

function clean(text: string): string {
  return text
    .replace(/\u2014/g, ', ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** Strip the markdown marks that read badly as plain text. Links keep their label and URL. */
export function markdownToPlain(markdown: string): string {
  return clean(
    markdown
      .replace(/```[a-z]*\n?/gi, '')
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/__(.+?)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
      .replace(/^\s*[-*]\s+/gm, '- ')
      .replace(/\n{3,}/g, '\n\n'),
  );
}

function excerpt(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(0, max - 3)).trimEnd()}...`;
}

/** One block as plain lines. Exhaustive over today's kinds; unknown kinds point at the thread. */
export function blockToPlain(block: PhilBlock): string {
  switch (block.kind) {
    case 'prose':
      return markdownToPlain(block.markdown);
    case 'metric': {
      const value = [block.value, block.unit].filter(Boolean).join(' ');
      const delta = block.delta ? ` (${block.delta})` : '';
      const caption = block.caption ? `\n${clean(block.caption)}` : '';
      return `${clean(block.label)}: ${value}${delta}${caption}`;
    }
    case 'table': {
      const lines: string[] = [];
      if (block.caption) lines.push(clean(block.caption));
      for (const row of block.rows.slice(0, FALLBACK_CAPS.tableRowsMax)) {
        lines.push(`- ${block.columns.map((col, i) => `${col}: ${row[i] ?? ''}`).join('; ')}`);
      }
      const more = block.rows.length - FALLBACK_CAPS.tableRowsMax;
      if (more > 0) lines.push(`(${more} more rows in the thread)`);
      return lines.join('\n');
    }
    case 'callout': {
      const title = block.title ? `${clean(block.title)}: ` : '';
      return `${title}${markdownToPlain(block.body)}`;
    }
    case 'card': {
      const lines = [clean(block.card.title)];
      if (block.card.summary) lines.push(clean(block.card.summary));
      for (const field of block.card.fields ?? []) {
        const v = field.value;
        if (v !== undefined && v !== null && v !== '') lines.push(`- ${field.label}: ${String(v)}`);
      }
      return lines.join('\n');
    }
    case 'document': {
      const body = excerpt(markdownToPlain(block.body), FALLBACK_CAPS.documentExcerptMax);
      return `${clean(block.title)}\n${body}\n(The full document is in the thread.)`;
    }
    case 'setup_step': {
      const why = block.why ? `\n${clean(block.why)}` : '';
      return `${clean(block.ask)}${why}\n(${clean(block.actionLabel)} in the thread.)`;
    }
    case 'tool_inventory': {
      const options = block.options.map((o) => `- ${o.label}`).join('\n');
      return `${clean(block.ask)}\n${options}\n(Answer in the thread.)`;
    }
    case 'activity': {
      const header = block.span?.label
        ? `${clean(block.person.name)} (${clean(block.span.label)})`
        : clean(block.person.name);
      const lines = [header];
      for (const item of block.items.slice(0, FALLBACK_CAPS.tableRowsMax)) {
        lines.push(`- ${clean(item.verb)} ${clean(item.object)}`);
      }
      const more = block.items.length - FALLBACK_CAPS.tableRowsMax;
      if (more > 0) lines.push(`(${more} more items in the thread)`);
      return lines.join('\n');
    }
    case 'background_task': {
      const steps = block.steps
        .slice(0, FALLBACK_CAPS.tableRowsMax)
        .map((s) => `- ${clean(s)}`)
        .join('\n');
      const body = steps.length > 0 ? `\n${steps}` : '';
      return `${clean(block.title)} (~${block.estimatedMinutes} min)${body}\n(Start in the thread.)`;
    }
    case 'surface': {
      const title = block.title ? `${clean(block.title)}: ` : '';
      return `${title}open the thread to see this view.`;
    }
    default:
      return 'Open the thread to see this part.';
  }
}

function expectationLine(message: SendToUserMessage): string | null {
  switch (message.expects) {
    case 'choice':
      return `Reply in the thread with one of: ${(message.choices ?? []).join(', ')}.`;
    case 'approval':
      return 'This needs your approval in the thread before anything happens.';
    case 'secure_input':
      return `Open the thread to enter ${message.secureInput?.label ?? 'it'} securely. Never send it by text or email.`;
    default:
      return null;
  }
}

/**
 * Render the whole message as plain text, capped, ending with the thread link.
 * Pure; never throws. The link is always present, even when the body is cut.
 */
export function renderPlainText(message: SendToUserMessage, threadPath: string): string {
  const parts: string[] = [];
  if (message.text) parts.push(markdownToPlain(message.text));
  for (const block of message.blocks) {
    const text = blockToPlain(block);
    if (text) parts.push(text);
  }
  const ask = expectationLine(message);
  if (ask) parts.push(ask);
  const link = `Open in Mind Light: ${threadLink(threadPath)}`;
  const body = excerpt(parts.join('\n\n'), FALLBACK_CAPS.totalMax - link.length - 2);
  return `${body}\n\n${link}`;
}
