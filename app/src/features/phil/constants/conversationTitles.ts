/** Sidebar + composer: shown until the first real user send (then fallback or AI title applies). */
export const NEW_CONVERSATION_PLACEHOLDER_TITLE = 'New conversation';

/**
 * True when the stored title is still generic (any casing / legacy DB strings).
 */
export const isConversationTitlePlaceholder = (title: string | null | undefined): boolean => {
  if (title == null) return true;
  const t = String(title).trim().toLowerCase();
  if (!t) return true;
  return (
    t === NEW_CONVERSATION_PLACEHOLDER_TITLE.toLowerCase() ||
    t === 'untitled' ||
    t === 'conversation'
  );
};
