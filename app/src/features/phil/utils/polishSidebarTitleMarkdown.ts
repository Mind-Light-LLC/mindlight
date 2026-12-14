/** Turn common model title emphasis (*Draft:* …) into readable plain text for lists. */
export function polishSidebarTitleMarkdownForDisplay(raw: string): string {
  let s = String(raw ?? '')
    .replace(/\r\n/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!s) return '';

  // *Label*: or *Label:* → Label:
  s = s.replace(/\*\s*([^*]{1,48}?)\s*\*\s*:\s*/g, '$1: ');

  // Remaining *segments*
  s = s.replace(/\*([^*]+)\*/g, '$1');

  // __bold__ / _italic_ (conservative)
  s = s.replace(/_{2}([^_]+)_{2}/g, '$1');
  s = s.replace(/(^|\s)_([^_]{1,48})_(\s|$)/g, '$1$2$3');

  return s.replace(/\s+/g, ' ').trim();
}
