/**
 * Shipped Phil capability release catalog and Turn 1 watermark introducer.
 *
 * Introduces at most ONE unseen, role-eligible, flag-enabled capability on the
 * opening turn of a new chat when natural, and stays completely silent (0 tokens)
 * on follow-up turns, urgent/tactical single-fact asks, ineligible roles, dark
 * flags, or once all eligible releases have been seen.
 *
 * Pure module: no I/O, zero `any`, zero em or en dashes.
 */

export type PhilCapabilityDomain =
  'grants' | 'donors' | 'finances' | 'verification' | 'compliance' | 'programs' | 'governance';

export interface PhilCapabilityRelease {
  readonly id: string;
  readonly seq: number;
  readonly title: string;
  readonly oneLinePitch: string;
  readonly domains: readonly PhilCapabilityDomain[];
  readonly eligibleRoles: readonly string[];
  readonly keywords: readonly string[];
  readonly softwareSlugs?: readonly string[];
  readonly requiredOrgFlag?: string;
}

export const PHIL_CAPABILITY_RELEASES: readonly PhilCapabilityRelease[] = [
  {
    id: 'uploaded_rfp_grant_drafting',
    seq: 1,
    title: 'Uploaded RFP grant drafting',
    oneLinePitch:
      'drafting grant responses from uploaded custom non-catalog RFP PDFs cross-checked against org budgets and financial statements',
    domains: ['grants'],
    eligibleRoles: ['owner', 'admin', 'executive_director', 'editor', 'staff'],
    keywords: [
      'grant',
      'grants',
      'rfp',
      'nofo',
      'loi',
      'proposal',
      'application',
      'funder',
      'foundation',
      'narrative',
    ],
    softwareSlugs: ['instrumentl', 'google_workspace', 'salesforce'],
  },
  {
    id: 'multi_source_donor_csv_dedup',
    seq: 2,
    title: 'Multi-source donor CSV deduplication',
    oneLinePitch:
      'importing and deduplicating donor gift CSVs across fundraising tools with human review before commit',
    domains: ['donors', 'finances'],
    eligibleRoles: ['owner', 'admin', 'executive_director', 'treasurer', 'editor', 'staff'],
    keywords: [
      'donor',
      'donors',
      'donation',
      'donations',
      'gift',
      'gifts',
      'csv',
      'import',
      'dedup',
      'deduplicate',
      'crm',
      'giving',
      'stewardship',
      'supporter',
    ],
    softwareSlugs: [
      'givebutter',
      'bloomerang',
      'littlegreenlight',
      'donorperfect',
      'neoncrm',
      'kindful',
      'stripe',
      'salesforce',
      'blackbaud',
    ],
  },
  {
    id: 'ca_compliance_obligation_watch',
    seq: 3,
    title: 'Federal Form 990 and California compliance obligation watch',
    oneLinePitch:
      'surfacing US federal Form 990 and California RRF-1 and AB 488 compliance obligations with cited record provenance',
    domains: ['grants', 'verification', 'compliance'],
    eligibleRoles: ['owner', 'admin', 'executive_director', 'treasurer'],
    keywords: [
      '990',
      'rrf-1',
      'rrf1',
      'ab 488',
      'ab488',
      'ct-tr-1',
      'compliance',
      'filing',
      'filings',
      'obligation',
      'obligations',
      'registry',
      'attorney general',
      'audit',
      'verification',
    ],
    softwareSlugs: ['quickbooks', 'financialedge'],
  },
  {
    id: 'funder_data_room_snapshots',
    seq: 4,
    title: 'Governed funder data-room snapshots',
    oneLinePitch:
      'assembling read-only, citation-backed funder due-diligence snapshots gated behind leadership approval',
    domains: ['grants', 'finances', 'governance'],
    eligibleRoles: ['owner', 'admin', 'executive_director'],
    keywords: ['data room', 'due diligence', 'funder packet', 'snapshot', 'diligence'],
    requiredOrgFlag: 'multi_stakeholder_orchestration_v1',
  },
] as const;

const INELIGIBLE_ROLES: ReadonlySet<string> = new Set([
  '',
  'donor',
  'volunteer',
  'beneficiary',
  'viewer',
  'public',
  'anonymous',
  'guest',
]);

const INTERNAL_SUFFIX_RE = /\n\n\[[A-Z][^\]]*\][\s\S]*$/;

const EXPLICIT_URGENCY_RE =
  /\b(?:urgent(?:ly)?|asap|right\s+now|immediately|emergency|time[- ]sensitive|overdue\s+today|hurry|quick\s+lookup|just\s+give\s+me)\b/i;

const GREETING_OR_OPEN_CHECKIN_RE =
  /^(?:(?:hey|hi|hello|howdy|yo|good\s+(?:morning|afternoon|evening)|morning|afternoon|evening)\b|(?:what(?:'s|\s+is)\s+(?:new|up|on\s+(?:my|our)\s+(?:plate|radar))|catch\s*(?:me|us)\s+up|brief(?:ing)?\b|give\s+(?:me|us)\s+(?:a|the)\s+(?:briefing|rundown|recap|update)|anything\s+(?:i|we)\s+should\s+know|where\s+did\s+we\s+leave\s+off|what\s+can\s+you\s+(?:do|help)|how\s+can\s+you\s+help|let'?s\s+(?:work|look|start|review|plan|tackle|prepare|focus)|working\s+on\b|help\s+(?:me|us)\s+(?:plan|prepare|think|work|organize|review|draft)))/i;

const SHORT_DIRECT_FACT_DEMAND_RE =
  /^(?:what(?:'s|\s+is|\s+are)\s+(?:our|the|my)\b|how\s+(?:much|many)\b|when\s+(?:is|are|does)\b|who\s+(?:is|are)\b|(?:show|give|get|pull|check|find|look\s*up)\s+(?:me\s+|us\s+)?(?:our|the|my)?\s*(?:current\s+|latest\s+|total\s+|ytd\s+)?(?:cash|balance|balances|ein|tax\s+id|runway|burn|budget|revenue|expenses?|headcount|deadline)s?\b|(?:(?:our|current|total|ytd)\s+)?(?:cash(?:\s+balance|\s+on\s+hand)?|ein|tax\s+id|burn\s+rate|runway|bank\s+balance)[?!.,\s]*$)/i;

const DOMAIN_ALIASES: Readonly<Record<PhilCapabilityDomain, readonly string[]>> = {
  grants: ['grant', 'grants', 'rfp', 'nofo', 'loi', 'funder'],
  donors: ['donor', 'donors', 'giving', 'stewardship', 'crm', 'campaign', 'campaigns'],
  finances: ['finance', 'finances', 'financial', 'financials', 'ledger', 'budget', 'accounting'],
  verification: ['verification', 'verify', 'auditing', 'audit', 'trust'],
  compliance: ['compliance', 'filing', 'filings', '990', 'rrf-1', 'governance'],
  programs: ['program', 'programs', 'impact', 'cases'],
  governance: ['governance', 'board', 'leadership', 'approvals'],
};

function cleanPromptText(raw: string): string {
  return (raw ?? '').replace(INTERNAL_SUFFIX_RE, '').replace(/\s+/g, ' ').trim();
}

/**
 * True for urgent/terse tactical asks ("urgent", "asap", "right now", "immediately")
 * or short (< 70 char) direct single-fact demands ("what is our cash balance",
 * "what is our ein") that are not greetings or open check-ins.
 */
export function isUrgentTacticalTurn(question: string): boolean {
  const clean = cleanPromptText(question);
  if (!clean) return false;
  if (EXPLICIT_URGENCY_RE.test(clean)) return true;
  if (GREETING_OR_OPEN_CHECKIN_RE.test(clean)) return false;
  return clean.length < 70 && SHORT_DIRECT_FACT_DEMAND_RE.test(clean);
}

function escapeRegex(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasKeywordMatch(haystackLower: string, keyword: string): boolean {
  const normalized = keyword.trim().toLowerCase();
  if (!normalized) return false;
  const pattern = new RegExp(
    `(^|[^a-z0-9])${escapeRegex(normalized).replace(/\\s\+/g, '\\s+')}([^a-z0-9]|$)`,
    'i',
  );
  return pattern.test(haystackLower);
}

function scoreCapabilityRelease(
  release: PhilCapabilityRelease,
  pageLower: string,
  questionLower: string,
  softwareSet: ReadonlySet<string>,
): number {
  let score = 0;
  if (pageLower) {
    const matchesPage = release.domains.some((domain) =>
      DOMAIN_ALIASES[domain].some((token) => hasKeywordMatch(pageLower, token)),
    );
    if (matchesPage) score += 6;
  }
  let keywordHits = 0;
  for (const kw of release.keywords) {
    if (hasKeywordMatch(questionLower, kw)) {
      keywordHits += 1;
      if (keywordHits >= 3) break;
    }
  }
  score += keywordHits * 3;
  if (release.softwareSlugs?.some((slug) => softwareSet.has(slug))) {
    score += 4;
  }
  return score;
}

export interface ResolveCapabilityReleaseIntroArgs {
  readonly firstTurn: boolean;
  readonly question: string;
  readonly pageContext?: string | null;
  readonly role?: string | null;
  readonly seenCapabilityIds: readonly string[];
  readonly enabledOrgFlags?: ReadonlySet<string>;
  readonly mentionedSoftwareSlugs?: readonly string[];
}

export function resolveCapabilityReleaseIntro(
  args: ResolveCapabilityReleaseIntroArgs,
): { release: PhilCapabilityRelease; directive: string } | null {
  if (!args.firstTurn) return null;
  const role = (args.role ?? '').trim().toLowerCase();
  if (INELIGIBLE_ROLES.has(role)) return null;
  if (isUrgentTacticalTurn(args.question)) return null;

  const seen = new Set(args.seenCapabilityIds);
  const candidates = PHIL_CAPABILITY_RELEASES.filter((release) => {
    if (seen.has(release.id)) return false;
    if (!release.eligibleRoles.includes(role)) return false;
    if (release.requiredOrgFlag && !args.enabledOrgFlags?.has(release.requiredOrgFlag)) {
      return false;
    }
    return true;
  });
  if (candidates.length === 0) return null;

  const pageLower = (args.pageContext ?? '').trim().toLowerCase();
  const questionLower = cleanPromptText(args.question).toLowerCase();
  const softwareSet = new Set(
    (args.mentionedSoftwareSlugs ?? []).map((slug) => slug.trim().toLowerCase()).filter(Boolean),
  );

  const ranked = candidates
    .map((release) => ({
      release,
      score: scoreCapabilityRelease(release, pageLower, questionLower, softwareSet),
    }))
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.release.seq - b.release.seq));

  const chosen = ranked[0]?.release;
  if (!chosen) return null;

  const directive =
    `[New capability available since this teammate's last chat: ${chosen.title} ` +
    `(${chosen.oneLinePitch}). If natural for their opening message, mention in one brief, ` +
    `warm sentence that you can now help with this and connect it to their recent work if ` +
    `relevant; skip if off-topic for their ask.]`;

  return { release: chosen, directive };
}
