/**
 * Heuristic “first draft” copy for event intake — org-aware, no LLM.
 * Keeps the agent workflow feeling like it *ran with* the user’s intent.
 */
import type { PhilParsedUserHints } from '../../utils/parsePhilUserHints';

export type PhilNonprofitDigest = {
  name?: string;
  missionStatement?: string | null;
  description?: string | null;
  tagline?: string | null;
  category?: string | null;
  location?: string | null;
};

const truncate = (s: string, max: number) => {
  const t = s.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1).trim()}…`;
};

/** Safely read common nonprofit fields from dashboard context (often untyped). */
export function pickPhilNonprofitDigest(nonprofit: unknown): PhilNonprofitDigest {
  if (!nonprofit || typeof nonprofit !== 'object') return {};
  const n = nonprofit as Record<string, unknown>;
  return {
    name: typeof n.name === 'string' ? n.name : undefined,
    missionStatement: typeof n.mission_statement === 'string' ? n.mission_statement : null,
    description: typeof n.description === 'string' ? n.description : null,
    tagline: typeof n.tagline === 'string' ? n.tagline : null,
    category: typeof n.category === 'string' ? n.category : null,
    location: typeof n.location === 'string' ? n.location : null,
  };
}

function possessiveOrg(orgName: string): string {
  const n = orgName.trim();
  if (!n) return 'Your organization';
  return /s$/i.test(n) ? `${n}'` : `${n}'s`;
}

/** Event “flavor” noun phrase from user text + optional parser hints. */
export function inferEventFlavor(userMessage: string, hints: PhilParsedUserHints): string {
  if (hints.suggestedTitle && hints.suggestedTitle.length <= 48) {
    return hints.suggestedTitle.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  const raw = userMessage.toLowerCase();
  const pairs: [RegExp, string][] = [
    [/\bcommunity\s+mixer\b/, 'Community mixer'],
    [/\b(?:spring|summer|fall|autumn|winter)\s+(?:gala|dinner|ball)\b/, 'Seasonal benefit'],
    [/\bopen\s+house\b/, 'Open house'],
    [/\bvolunteer\s+(?:appreciation|recognition)\b/, 'Volunteer appreciation'],
    [/\bfamily\s+night\b/, 'Family night'],
    [/\btraining\b|\bworkshop\b/, 'Workshop'],
    [/\b5k|fun\s*run|walkathon\b/, 'Community run / walk'],
    [/\bwebinar\b|\bvirtual\b/, 'Virtual gathering'],
    [/\bauction\b/, 'Auction'],
    [/\bfundraiser\b|\bgala\b/, 'Fundraiser'],
    [/\bmeet-?up\b/, 'Meet-up'],
    [/\bnetworking\b/, 'Networking evening'],
    [/\bcelebration\b/, 'Celebration'],
  ];
  for (const [re, label] of pairs) {
    if (re.test(raw)) return label;
  }
  if (/\bevent\b/.test(raw)) return 'Community event';
  return 'Community gathering';
}

export function buildPrefilledEventTitle(
  digest: PhilNonprofitDigest,
  userMessage: string,
  hints: PhilParsedUserHints,
): string {
  const org = digest.name?.trim() || 'Your organization';
  const flavor = inferEventFlavor(userMessage, hints);
  const possessive = possessiveOrg(org);
  return `${possessive} ${flavor}`;
}

export function buildPrefilledEventDescription(
  digest: PhilNonprofitDigest,
  userMessage: string,
  hints: PhilParsedUserHints,
): string {
  const org = digest.name?.trim() || 'Our organization';
  const flavor = inferEventFlavor(userMessage, hints);
  const mission =
    (digest.missionStatement && digest.missionStatement.trim()) ||
    (digest.tagline && digest.tagline.trim()) ||
    (digest.description && digest.description.trim()) ||
    '';

  const missionLine = mission
    ? truncate(mission, 280)
    : digest.category
      ? `We’re a ${digest.category.replace(/_/g, ' ')} nonprofit bringing people together around our work.`
      : 'We’re bringing supporters and community together for a focused, welcoming experience.';

  const userCue = truncate(userMessage.trim(), 200);
  const angle = userCue
    ? ` Based on your note (“${userCue}”), this draft frames the event around that intent.`
    : '';

  return (
    `**${flavor}** hosted by **${org}**.\n\n` +
    `${missionLine}${angle}\n\n` +
    `This is a **draft** — adjust tone, audience, and logistics below before you queue it for approval.`
  );
}

export function buildTimingNotesSeed(
  userMessage: string,
  hints: PhilParsedUserHints,
  digest: PhilNonprofitDigest,
): string {
  const lines: string[] = [];

  if (hints.roughDate === 'tomorrow') {
    lines.push('Mentioned **tomorrow** — confirm the exact start time and timezone.');
  } else if (hints.roughDate === 'this_weekend') {
    lines.push('Aimed at **this weekend** — which day and start time work best?');
  } else if (hints.roughDate === 'next_week') {
    lines.push('Targeting **next week** — prefer a weekday evening or weekend?');
  } else if (hints.roughDate === 'next_month') {
    lines.push(
      'Rough window: **next month** — any blackout dates or anchor dates we should respect?',
    );
  } else {
    lines.push(
      'What **date range** or **day of week** are you considering? (It’s OK if this is still flexible.)',
    );
  }

  lines.push(
    'Anything **hard constraints** (school calendar, grant reporting milestones, partner availability)?',
  );

  if (digest.location?.trim()) {
    lines.push(
      `Default host city on file: **${digest.location.trim()}** — still the right metro/region?`,
    );
  }

  return lines.join('\n');
}
