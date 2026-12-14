import type { PhilV3Card } from '@/types/philV3Envelope';

export const STYLE_PROMPTS = {
  overview:
    'Create a comprehensive campaign overview document. Include sections for the campaign purpose, goals, impact, timeline, and call to action. Make it professional and compelling.',
  newsletter:
    'Create a newsletter-style campaign update. Include a catchy headline, progress update, impact stories, upcoming milestones, and a donation call to action. Use a warm, engaging tone.',
  donor_brief:
    'Create a formal donor brief for major gift prospects. Include the case for support, organizational credibility, specific funding needs, expected outcomes, and recognition opportunities.',
  social_media:
    'Create a social media campaign kit with multiple post templates — one for Facebook, Twitter/X, Instagram, and LinkedIn. Include suggested hashtags and calls to action for each.',
  annual_report:
    'Create an annual report section for this campaign. Include financial summary, impact metrics, beneficiary stories, and future plans. Make it visually structured with headers and data callouts.',
};

/**
 * Build the Phil campaign-draft request prompt. Phrased to match the Phil
 * `campaign_draft` skill intent (a drafting verb plus a campaign-context word)
 * while avoiding its negative guard (no grant / funding-opportunity wording).
 * The campaign name and framing help the model shape tone and scope; the skill
 * itself grounds factual claims from the org's own data server-side.
 */
export const buildCampaignDraftPrompt = (style: string, campaign: CampaignFramingLike): string => {
  const name = (campaign?.name || '').trim() || 'this campaign';
  const tone = STYLE_PROMPTS[style as keyof typeof STYLE_PROMPTS] || STYLE_PROMPTS.overview;
  const lines = [`Draft a fundraising campaign for "${name}".`, tone];
  if (campaign?.description) lines.push(`Campaign description: ${campaign.description}`);
  if (campaign?.impact_statement) lines.push(`Impact focus: ${campaign.impact_statement}`);
  if (campaign?.target_audience) lines.push(`Audience: ${campaign.target_audience}`);
  return lines.join('\n');
};

/** The campaign framing fields the draft prompt reads (loose, mirrors the row). */
export interface CampaignFramingLike {
  name?: string | null;
  description?: string | null;
  impact_statement?: string | null;
  target_audience?: string | null;
}

/** Escape text for safe insertion into editor HTML. */
const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One paragraph per non-empty line of prose. */
const proseToParagraphs = (prose: string): string =>
  prose
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('');

/**
 * Render a Phil `campaign_draft` card as editor HTML. Prefers the card's structured
 * `data` mirror (`{ title, narrative, ask, ctas }`) and falls back to the bounded
 * `summary` prose. Returns '' when the card carries no usable content, so the
 * caller can keep the existing document untouched rather than wiping it.
 */
export const campaignDraftCardToHtml = (card: PhilV3Card): string => {
  const data = (card.data ?? {}) as {
    title?: unknown;
    narrative?: unknown;
    ask?: unknown;
    ctas?: unknown;
  };
  const title = (typeof data.title === 'string' && data.title.trim()) || card.title?.trim() || '';
  const narrative =
    typeof data.narrative === 'string' && data.narrative.trim()
      ? data.narrative.trim()
      : card.summary?.trim() || '';
  const ask = typeof data.ask === 'string' ? data.ask.trim() : '';
  const ctas = Array.isArray(data.ctas)
    ? data.ctas.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];

  const parts: string[] = [];
  if (title) parts.push(`<h1>${escapeHtml(title)}</h1>`);
  if (narrative) parts.push(proseToParagraphs(narrative));
  if (ask) parts.push(`<p><strong>${escapeHtml(ask)}</strong></p>`);
  if (ctas.length > 0) {
    parts.push(`<ul>${ctas.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>`);
  }
  return parts.join('');
};
