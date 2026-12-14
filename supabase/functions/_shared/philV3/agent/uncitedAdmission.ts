/**
 * Which marker-free or user-attributed sentences may ship without an org DB
 * citation (RV1 + user-grounded synthesis).
 *
 * Admits:
 * - explicit `[user:...]` citations attributing user-provided turn context;
 * - honest-unknown, status, framing, question, next-step, and capability shapes;
 * - connective analytical sentences (`synthesis`) inside a paragraph that
 *   already carries resolved citations, when they introduce zero new ungrounded
 *   figures and zero new ungrounded proper nouns.
 * Pure; never throws.
 */

import { extractFigures, sourceValues, unsupportedFigures } from './claimGrounding.ts';

/** The admitted shapes, named so telemetry and tests can say which rule kept a sentence. */
export type UncitedShape =
  'unknown' | 'status' | 'framing' | 'question' | 'next_step' | 'capability' | 'user' | 'synthesis';

export interface UncitedContext {
  /** True when at least one sibling sentence in the same paragraph has a resolved citation. */
  readonly hasCitedPeer?: boolean;
  /** Grounded prose and source snippets from cited sentences in the same paragraph. */
  readonly peerText?: string;
}

const PREFIX_RE = /^(?:(?:[-*+]|\d+[.)])\s+|>\s*|#{1,6}\s+)+/;
const INLINE_MARKERS_RE = /\[[a-z_-]+:[^\]]+\]/gi;
const USER_MARKER_SINGLE_RE = /^\[user:[^\s[\]:]+(?::[^\s[\]:]+)*\]$/i;

/** True when `marker` is a well-formed `[user:<ref>]` or `[user:<session>:<msg>]` tag. */
export function isUserMarker(marker: string): boolean {
  return USER_MARKER_SINGLE_RE.test(marker.trim());
}

const UNKNOWN_RES: readonly RegExp[] = [
  /\b(?:I|we) (?:do not|don't|cannot|can't|could not|couldn't|did not|didn't|am unable to|was unable to|wasn't able to|was not able to|am not able to)\s+(?:yet\s+|directly\s+)?(?:find|see|locate|confirm|verify|tell|determine|access|have|know|answer|pull|read|reach|work out|check|say|explain|show|deactivate|remove|revoke|disable|delete|change|modify|manage|edit|submit|approve|sign)\b/i,
  /\b(?:(?:the|your|our|this|that|neither|these|those)\s+)?(?:[\w-]+\s+){0,2}(?:records?|files?|notes?|application|grant|workspace|roster)\s+(?:do not|don't|does not|doesn't)\s+(?:say|state|show|explain|include|contain|mention|list|record|give|specify|indicate|have)\b/i,
  /\b(?:I(?:'d| would| will)?|we(?:'d| would)?) need\b/i,
  /\b(?:there is|there's|there are|I see|I found|I have|I've got|we have) no\b/i,
  /\b(?:isn't|aren't|wasn't|weren't|hasn't|haven't|is not|are not|has not|have not)(?: been)?(?: yet)? (?:recorded|connected|uploaded|entered|set up|added|on file|linked|shared|tracked|available|documented|explained|noted|stated|specified|listed|in (?:the|your|our) (?:workspace|records|books|files|notes|roster))\b/i,
  /\bnot (?:yet )?(?:on file|recorded|connected|documented|explained|listed|in (?:the|your|our) (?:workspace|records|books|files|notes|roster))\b/i,
  /\bno (?:[\w-]+ ){0,2}(?:record|records|data|information|entry|entries|figures?|details?|reason|note|notes|explanation|tool|way)\b/i,
  /\b(?:I'm|I am) not (?:sure|certain)\b|\bI (?:don't|do not) know\b/i,
  /\b(?:missing|unknown)\b/i,
];

const STATUS_RE =
  /^(?:(?:I|I've|I have) (?:just )?(?:checked|looked(?: at| through| in| for)?|searched|reviewed|read|went through|gone through|pulled up|scanned|queried)|(?:I'm|I am) (?:checking|looking|searching|reviewing|pulling)|(?:Checking|Looking|Searching|Reviewing|Pulling up)|Let me (?:check|look|search|pull|review)|(?:Yes|No),?\s+(?:it(?:'s| is)|that (?:money|fund|balance) is)\s+(?:donor-)?(?:restricted|unrestricted)|(?:It(?:'s| is)|That (?:money|fund|balance) is)\s+(?:donor-)?(?:restricted|unrestricted))\b/i;

const FRAMING_RE =
  /^(?:Here(?:'s| is| are)|Below|In short|To summarize|Summary|Short answer|Quick answer|Next steps?|A few options|Some options|Options)\b/i;

const GREETING_ACK_RE =
  /^(?:Hi|Hello|Hey|Welcome|Good (?:morning|afternoon|evening)|(?:Nice|Good|Great) to (?:meet|hear from) you|Got it|Thanks|Thank you|Understood|Sounds good|That makes sense|Of course|Sure(?: thing)?|Absolutely|No problem|All set)\b/i;

const NEXT_STEP_RE =
  /^(?:Want me to|Would you like|Should I|Shall I|Do you want|If you(?:'d)? (?:want|like|prefer|add|upload|share|connect|record|enter|send|tell|reply)|Once you|When you|You can|You could|You may want|You might|An? (?:workspace |organization )?admin can|To (?:get|do|see|fix|add|check|start|finish|remove|deactivate|manage|update|change|connect|complete)|Go to|Head to|Visit|Upload|Add|Connect|Share|Send(?: me)?|Tell me|Let me know|Name the|Pick|Choose|Ask me|Try asking|Open|Point me|Reply(?: here| with)?|Text me|Message me|Just (?:reply|send|share|tell|ask)|Feel free to)\b/i;

const CAPABILITY_RE =
  /^(?:I can|I could|I'm able to|I am able to|I'd be (?:glad|happy) to|I would be (?:glad|happy) to|Happy to|Glad to|I'm here to|I am here to|I'm ready to|I am ready to|I(?:'ll| will) help|I help|I act as|I serve as|I work as|Right now,?(?: even before you connect any software,?)? you can|(?:Look up|Search for|Find|Draft|Review|Track|Connect|Import|Export|Check|Verify|Parse|Extract)\b)/i;

const SYNTHESIS_CUE_RE =
  /\b(?:however|while|whereas|although|though|even so|nevertheless|nonetheless|that said|by contrast|in contrast|on the other hand|overall|together|taken together|in practice|in other words|as a result|therefore|consequently|accordingly|meaning|which means|this means|that means)\b|^(?:both|neither|either|still|yet|so)\b/i;

const ACTION_CLAIM_RE =
  /\bI (?:have |just )?(?:updated|submitted|approved|deleted|created|sent|moved|staged|published)\b/i;

const MONEY_RE = /[$€£¥%]|\b(?:USD|dollars?|cents?|percent)\b/i;
const DIGIT_RE = /\d/;
const YEAR_RE = /\b(?:19|20)\d{2}\b/g;
const FORM_RE =
  /\b(?:990(?:-[A-Z]{1,2})?|1099(?:-[A-Z]{1,4})?|W-?9|1023(?:-EZ)?|501\(c\)\(3\)|9-digit|\d{2}-\d{7})(?=[\s.,;:!?)]|$)/gi;
const RELATIVE_PERIOD_RE =
  /\b(?:this|current|prior|previous) (?:fiscal year|tax year|year|quarter|month|grant period)\b/gi;
const DIRECT_USER_QUESTION_RE =
  /^(?:Can you confirm|Could you confirm|Would you confirm|Does that (?:match|sound right|look right)|Is (?:that|this) your (?:organization|nonprofit|EIN)|What(?:'s| is) your (?:name|full name|role|title|work email|email)|What do you do at|Who am I speaking with|And what(?:'s| is) your (?:name|role))\b.*\?$/i;
const GREETING_NAME_RE =
  /^((?:Hi|Hello|Hey|Welcome|Thanks|Thank you|Got it|Good to meet you|Nice to meet you),?\s+)[A-Z][a-z]{1,20}(?=[!.,?\s]|$)/;
const CLOSING_NAME_RE = /,\s*[A-Z][a-z]{1,20}([!.?]?)$/;
const COUNT_WORD_RE =
  /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|dozen|dozens|twice|half|several)\b/gi;
const DATE_WORD_RE =
  /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|yesterday|tonight|(?:last|next|this) (?:week|month|year|quarter|fiscal year))\b/gi;
const RANKING_RE =
  /\b(?:most|least|largest|biggest|smallest|highest|lowest|top|best|worst|more than|fewer|less than|majority|overdue|due|late|behind|ahead|increased|decreased|grew|declined|dropped|doubled|record)\b/i;
const CONTRAST_RE =
  /\b(?:but|however|although|though|whereas|while)\b(?!\s+(?:I|you|we)(?:'ll|'d| can| could| will| would)\b|\s+(?:if|once|when)\b)|;/i;

const COMMON_CAPS = new Set([
  'I',
  "I'm",
  "I'd",
  "I'll",
  "I've",
  'Phil',
  'Mind',
  'Light',
  'Mission',
  'Ledger',
  'Grants',
  'Donors',
  'Finances',
  'Programs',
  'Today',
  'More',
  'Compliance',
  'Team',
  'Impact',
  'Home',
  'Settings',
  'Workspace',
  'Organization',
  'Nonprofit',
  'Admin',
  'Members',
  'Member',
  'Access',
  'Page',
  'EIN',
  'IRS',
  'Form',
  'GAAP',
  'CPA',
  'Board',
  'Executive',
  'Director',
  'Founder',
  'Leader',
  'Staff',
  'Chair',
  'President',
  'Treasurer',
  'Secretary',
  'California',
  'Federal',
  'State',
  'CSV',
  'PDF',
  'SMS',
  'QuickBooks',
  'Stripe',
  'Candid',
  'GuideStar',
  'ProPublica',
  'Submittable',
  'Plaid',
  'Givebutter',
  'Zeffy',
  'Donorbox',
  'Bloomerang',
  'Little',
  'Green',
  'Neon',
  'CRM',
  'DonorPerfect',
  'Instrumentl',
  'Foundant',
  'Fluxx',
  'Blackbaud',
  'Google',
  'Sheets',
  'Drive',
  'Gmail',
  'Salesforce',
  'HubSpot',
  'Mailchimp',
  'Eventbrite',
  'Airtable',
  'Ramp',
  'Brex',
  'Vault',
  'Integrations',
  'OAuth',
]);

const stripWordPunct = (w: string): string => w.replace(/^[("'“‘]+|[)"'”’.,!?:;]+$/g, '');

function rawBodyOf(sentence: string): string {
  return sentence
    .replace(PREFIX_RE, '')
    .replace(/[*_`]+/g, '')
    .trim();
}

function bodyOf(sentence: string): string {
  return rawBodyOf(sentence).replace(/^(?:however|but),\s+/i, '');
}

function namesSomething(body: string, allowedCaps?: ReadonlySet<string>): boolean {
  const cleaned = body.replace(GREETING_NAME_RE, '$1').replace(CLOSING_NAME_RE, '$1');
  const words = cleaned.split(/\s+/).filter(Boolean);
  for (let i = 1; i < words.length; i += 1) {
    const word = stripWordPunct(words[i]);
    if (!/^[A-Z]/.test(word) || COMMON_CAPS.has(word) || allowedCaps?.has(word)) continue;
    if (/[:.!?]$/.test(words[i - 1])) continue;
    return true;
  }
  return false;
}

function hasFigure(body: string, honestUnknown: boolean): boolean {
  if (MONEY_RE.test(body)) return true;
  const withoutForms = body.replace(FORM_RE, '');
  if (honestUnknown) return DIGIT_RE.test(withoutForms.replace(YEAR_RE, ''));
  COUNT_WORD_RE.lastIndex = 0;
  DATE_WORD_RE.lastIndex = 0;
  return (
    DIGIT_RE.test(withoutForms) ||
    COUNT_WORD_RE.test(withoutForms) ||
    DATE_WORD_RE.test(withoutForms)
  );
}

function shapeOf(body: string): UncitedShape | null {
  if (UNKNOWN_RES.some((re) => re.test(body))) return 'unknown';
  if (STATUS_RE.test(body)) return 'status';
  if (CAPABILITY_RE.test(body)) return 'capability';
  if (NEXT_STEP_RE.test(body)) return 'next_step';
  if (body.endsWith('?')) return 'question';
  const words = body.split(/\s+/).length;
  if (GREETING_ACK_RE.test(body) && words <= 24) return 'framing';
  if (words > 14) return null;
  if (body.endsWith(':')) return 'framing';
  if (FRAMING_RE.test(body) && !/:\s*\S/.test(body)) return 'framing';
  return null;
}

function isGroundedSynthesis(rawBody: string, peerText: string): boolean {
  if (!rawBody || !SYNTHESIS_CUE_RE.test(rawBody) || ACTION_CLAIM_RE.test(rawBody)) return false;
  const cleaned = rawBody.replace(FORM_RE, '').replace(RELATIVE_PERIOD_RE, '');
  const peerLower = peerText.toLowerCase();
  for (const m of cleaned.matchAll(COUNT_WORD_RE)) {
    if (!peerLower.includes(m[0].toLowerCase())) return false;
  }
  for (const m of cleaned.matchAll(DATE_WORD_RE)) {
    if (!peerLower.includes(m[0].toLowerCase())) return false;
  }
  if (MONEY_RE.test(cleaned) || DIGIT_RE.test(cleaned)) {
    if (!peerText.trim()) return false;
    const figs = extractFigures(cleaned);
    if (figs.length > 0 && unsupportedFigures(cleaned, peerText).length > 0) return false;
    const peerNums = new Set(sourceValues(peerText));
    for (const dm of cleaned.matchAll(/\b\d+\b/g)) {
      const n = Number(dm[0]);
      if (figs.length === 0 && !peerNums.has(n)) return false;
    }
    if (figs.length === 0 && MONEY_RE.test(cleaned)) return false;
  }
  const peerCaps = new Set<string>();
  for (const token of peerText.split(/\s+/)) {
    const w = stripWordPunct(token);
    if (/^[A-Z]/.test(w)) peerCaps.add(w);
  }
  return !namesSomething(rawBody, peerCaps);
}

/**
 * The shape that lets a sentence ship without an org DB citation, or null when
 * it must be dropped. Admits `[user:...]` citations and connective paragraph
 * synthesis introducing zero new ungrounded figures or proper nouns.
 */
export function uncitedShape(sentence: string, context?: UncitedContext): UncitedShape | null {
  const markers = sentence.match(INLINE_MARKERS_RE) ?? [];
  if (markers.length > 0) {
    return markers.every(isUserMarker) ? 'user' : null;
  }
  const rawBody = rawBodyOf(sentence);
  const body = bodyOf(sentence);
  if (!body) return null;
  if (!CONTRAST_RE.test(body)) {
    const shape = shapeOf(body);
    if (shape === 'unknown') {
      if (!hasFigure(body, true)) return shape;
    } else if (shape && !hasFigure(body, false) && !RANKING_RE.test(body)) {
      if (shape === 'question' && DIRECT_USER_QUESTION_RE.test(body)) return shape;
      if (!namesSomething(body)) return shape;
    }
  }
  if (context?.hasCitedPeer && isGroundedSynthesis(rawBody, context.peerText ?? '')) {
    return 'synthesis';
  }
  return null;
}
