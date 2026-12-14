/**
 * Lightweight extraction of dates, event nouns, amounts, and place snippets from the user line.
 * Used to prefill Phil intake cards before submit (editable — never auto-submits).
 */

export type PhilRoughDate = 'tomorrow' | 'next_week' | 'this_weekend' | 'next_month';

export type PhilParsedUserHints = {
  roughDate?: PhilRoughDate;
  /** Short title guess for `name` fields (e.g. "Annual gala"). */
  suggestedTitle?: string;
  /** Venue / city fragment for `location`. */
  locationSnippet?: string;
  /** Parsed USD integer from phrases like "$10k goal". */
  goalAmountUsd?: number;
};

const USD_AMOUNT = /\$\s*([\d,]+(?:\.\d+)?)\s*(k)?\b/i;

export function parsePhilUserHints(message: string): PhilParsedUserHints {
  const raw = String(message || '').trim();
  if (!raw) return {};

  const out: PhilParsedUserHints = {};

  if (/\bnext\s+month\b/i.test(raw)) out.roughDate = 'next_month';
  else if (/\bnext\s+week\b/i.test(raw)) out.roughDate = 'next_week';
  else if (/\b(this\s+)?weekend\b/i.test(raw)) out.roughDate = 'this_weekend';
  else if (/\btomorrow\b/i.test(raw)) out.roughDate = 'tomorrow';

  const mixer = /\bcommunity\s+mixer\b/i.exec(raw);
  const openHouse = /\bopen\s+house\b/i.exec(raw);
  const gala = /\b(?:annual\s+)?gala(?:\s+dinner)?\b/i.exec(raw);
  const fundraiser = /\bfundraiser\b/i.exec(raw);
  const auction = /\bauction\b/i.exec(raw);
  const workshop = /\bworkshop\b|\btraining\b/i.exec(raw);
  const volunteerAppreciation = /\bvolunteer\s+(?:appreciation|recognition|thank)\b/i.exec(raw);
  if (mixer) out.suggestedTitle = 'Community mixer';
  else if (openHouse) out.suggestedTitle = 'Open house';
  else if (volunteerAppreciation) out.suggestedTitle = 'Volunteer appreciation';
  else if (gala) out.suggestedTitle = gala[0].replace(/\s+/g, ' ');
  else if (fundraiser) out.suggestedTitle = 'Fundraiser';
  else if (auction) out.suggestedTitle = 'Auction';
  else if (workshop) out.suggestedTitle = 'Workshop';

  const inCity = /\b(?:in|at)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/.exec(raw);
  if (inCity?.[1]) out.locationSnippet = inCity[1];

  const usd = USD_AMOUNT.exec(raw);
  if (usd?.[1]) {
    let n = parseFloat(usd[1].replace(/,/g, ''));
    if (usd[2]?.toLowerCase() === 'k') n *= 1000;
    if (Number.isFinite(n) && n > 0) out.goalAmountUsd = Math.round(n);
  }

  return out;
}
