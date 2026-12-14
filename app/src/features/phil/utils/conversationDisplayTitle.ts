import {
  isConversationTitlePlaceholder,
  NEW_CONVERSATION_PLACEHOLDER_TITLE,
} from '../constants/conversationTitles';
import { buildFallbackConversationTitle } from '../hooks/philSendConversationState';
import type { PhilConversationSummary } from '../types';
import {
  conversationTitleLooksLikePromptLeak,
  sanitizeAiConversationTitle,
} from './sanitizeAiConversationTitle';
import { polishSidebarTitleMarkdownForDisplay } from './polishSidebarTitleMarkdown';

function polishSidebarLabel(s: string): string {
  const polished = polishSidebarTitleMarkdownForDisplay(s);
  return polished.length > 0 ? polished : s.trim();
}

/** Verbatim prompt fragments that should not appear as sidebar titles. */
export function conversationTitleLooksLikeRawPrompt(raw: string): boolean {
  const t = raw.trim();
  if (!t) return false;
  if (conversationTitleLooksLikePromptLeak(t)) return true;
  if (/^[\\/][a-z][a-z0-9_]*(\s|$)/i.test(t)) return true;
  if (t.endsWith('…') && t.length >= 40) return true;
  return false;
}

/** Row label: AI title when present; otherwise placeholder until auto-title lands. */
export function resolveConversationSidebarTitle(conversation: PhilConversationSummary): string {
  const raw = String(conversation.title ?? '').trim();

  if (!isConversationTitlePlaceholder(raw)) {
    if (conversationTitleLooksLikeRawPrompt(raw)) {
      const repaired = buildFallbackConversationTitle(raw);
      if (repaired !== NEW_CONVERSATION_PLACEHOLDER_TITLE) {
        return polishSidebarLabel(repaired);
      }
      return NEW_CONVERSATION_PLACEHOLDER_TITLE;
    }
    const cleaned = sanitizeAiConversationTitle(raw);
    return polishSidebarLabel(cleaned ?? raw);
  }

  return NEW_CONVERSATION_PLACEHOLDER_TITLE;
}
