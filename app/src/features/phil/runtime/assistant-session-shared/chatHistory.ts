export const asChatHistory = (
  history: Array<{ role: string; content: string }> | undefined,
): Array<{ role: 'user' | 'assistant' | 'system'; content: string }> => {
  if (!Array.isArray(history)) return [];
  const out: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> = [];
  for (const entry of history) {
    if (!entry || typeof entry !== 'object') continue;
    const role = entry.role === 'assistant' || entry.role === 'system' ? entry.role : 'user';
    const content = typeof entry.content === 'string' ? entry.content : '';
    if (!content.trim()) continue;
    out.push({ role, content });
  }
  return out;
};
