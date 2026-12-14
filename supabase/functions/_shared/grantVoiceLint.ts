/**
 * Deterministic organizational voice and LLM-cliche prose linter for grant
 * narratives, funder reports, and board packets.
 *
 * Catches unmistakable LLM-smell vocabulary, throat-clearing openings and
 * conclusions, Unicode em dashes (\u2014), organization-banned terminology,
 * and house perspective drift before a draft is staged or exported.
 *
 * Pure, synchronous, zero network, zero `any`, strict Deno.
 */

export type VoiceLintCategory =
  'llm_cliche' | 'throat_clearing' | 'em_dash' | 'banned_terminology' | 'perspective_mismatch';

export type VoiceLintSeverity = 'error' | 'warning';

export interface OrganizationalVoiceProfileInput {
  perspective?: 'first_person_plural' | 'third_person_org' | 'mixed' | null;
  preferredCommunityTerms?: readonly string[] | null;
  avoidedTerms?: readonly string[] | null;
  bannedTerms?: readonly string[] | null;
  preferredReplacements?: Readonly<Record<string, string>> | null;
  orgName?: string | null;
}

export interface VoiceLintFinding {
  ruleId: string;
  category: VoiceLintCategory;
  severity: VoiceLintSeverity;
  matchedText: string;
  offset: number;
  length: number;
  message: string;
  suggestion: string;
}

export interface VoiceLintResult {
  passed: boolean;
  errorCount: number;
  warningCount: number;
  findings: VoiceLintFinding[];
}

interface PatternRule {
  ruleId: string;
  category: 'llm_cliche' | 'throat_clearing';
  pattern: RegExp;
  message: string;
  suggestion: string;
}

const LLM_CLICHE_AND_OPENING_RULES: readonly PatternRule[] = [
  {
    ruleId: 'cliche-delve',
    category: 'llm_cliche',
    pattern: /\bdelve(?:s|d|ing)?\b/gi,
    message: 'Avoid LLM-cliche verb "delve" in grant and report prose.',
    suggestion: 'Use a direct verb such as "examine", "detail", or "review".',
  },
  {
    ruleId: 'cliche-tapestry',
    category: 'llm_cliche',
    pattern: /\btapestry\b/gi,
    message: 'Avoid figurative LLM cliche "tapestry".',
    suggestion: 'Describe the specific community, neighborhood, or program facts directly.',
  },
  {
    ruleId: 'cliche-testament-to',
    category: 'llm_cliche',
    pattern: /\btestament\s+to\b/gi,
    message: 'Avoid formulaic phrase "testament to".',
    suggestion: 'Cite the concrete program outcome or record evidence directly.',
  },
  {
    ruleId: 'cliche-holistic-synergies',
    category: 'llm_cliche',
    pattern: /\bholistic\s+synerg(?:y|ies)\b/gi,
    message: 'Avoid corporate/LLM buzzword "holistic synergies".',
    suggestion: 'Name the specific partner agencies and referral or service steps.',
  },
  {
    ruleId: 'cliche-underserved-stakeholders',
    category: 'llm_cliche',
    pattern: /\bunderserved\s+stakeholders\b/gi,
    message: 'Avoid generic bureaucratic label "underserved stakeholders".',
    suggestion: 'Name the specific people served using the organization preferred community terms.',
  },
  {
    ruleId: 'cliche-beacon-or-catalyst',
    category: 'llm_cliche',
    pattern:
      /\b(?:beacon\s+of\s+hope|catalyze(?:s|d|ing)?\s+transformative|paradigm\s+shift|multifaceted\s+landscape)\b/gi,
    message: 'Avoid inflated LLM boilerplate phrasing.',
    suggestion: 'Replace with plain, verifiable program counts, dates, and outcomes.',
  },
  {
    ruleId: 'throat-clearing-in-conclusion',
    category: 'throat_clearing',
    pattern: /\bin\s+conclusion,\s*it\s+is\s+clear(?:\s+that)?\b/gi,
    message: 'Remove throat-clearing conclusion filler.',
    suggestion: 'Start the closing sentence directly with the requested funding or key outcome.',
  },
  {
    ruleId: 'throat-clearing-opening',
    category: 'throat_clearing',
    pattern:
      /(?:^|\n\s*)(?:it\s+is\s+(?:important|worth)\s+to\s+note\s+that|it\s+is\s+worth\s+noting\s+that|in\s+today['\u2019]s\s+rapidly\s+evolving\b[^\n,.]*|as\s+we\s+navigate\s+the\s+complexities\s+of\b|at\s+the\s+heart\s+of\s+our\s+mission\s+lies\b)/gi,
    message: 'Remove throat-clearing sentence opening.',
    suggestion: 'Open directly with the community need, program action, or cited fact.',
  },
];

const EM_DASH_CHAR = '\u2014';

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectBannedTerms(profile?: OrganizationalVoiceProfileInput | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!profile) return map;

  const preferredFallback =
    profile.preferredCommunityTerms && profile.preferredCommunityTerms.length > 0
      ? profile.preferredCommunityTerms[0]
      : null;

  const rawTerms = [...(profile.avoidedTerms ?? []), ...(profile.bannedTerms ?? [])];
  for (const raw of rawTerms) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    // Skip terms already covered by built-in cliche rule to prevent duplicate findings at same span.
    if (key === 'underserved stakeholders') continue;
    const explicitReplacement =
      profile.preferredReplacements?.[trimmed] ?? profile.preferredReplacements?.[key] ?? null;
    const suggestion = explicitReplacement
      ? `Replace with "${explicitReplacement}" per organizational voice profile.`
      : preferredFallback
        ? `Avoid "${trimmed}"; consider organizational preferred term "${preferredFallback}".`
        : `Remove or replace "${trimmed}" per organizational voice profile.`;
    map.set(key, suggestion);
  }

  if (profile.preferredReplacements) {
    for (const [banned, replacement] of Object.entries(profile.preferredReplacements)) {
      const key = banned.trim().toLowerCase();
      if (key && key !== 'underserved stakeholders' && replacement.trim()) {
        map.set(key, `Replace with "${replacement.trim()}" per organizational voice profile.`);
      }
    }
  }

  return map;
}

/**
 * Lint a draft grant narrative or report section against universal anti-LLM
 * prose standards and the organization's confirmed voice profile.
 */
export function lintOrganizationalVoice(
  text: string,
  voiceProfile?: OrganizationalVoiceProfileInput | null,
): VoiceLintResult {
  const findings: VoiceLintFinding[] = [];
  if (!text) {
    return { passed: true, errorCount: 0, warningCount: 0, findings };
  }

  const preferredTerm =
    voiceProfile?.preferredCommunityTerms && voiceProfile.preferredCommunityTerms.length > 0
      ? voiceProfile.preferredCommunityTerms[0]
      : null;

  for (const rule of LLM_CLICHE_AND_OPENING_RULES) {
    const re = new RegExp(rule.pattern.source, rule.pattern.flags);
    for (const match of text.matchAll(re)) {
      const rawMatch = match[0];
      const leadingWs = rawMatch.length - rawMatch.trimStart().length;
      const matchedText = rawMatch.trim();
      const offset = (match.index ?? 0) + leadingWs;
      const suggestion =
        rule.ruleId === 'cliche-underserved-stakeholders' && preferredTerm
          ? `Replace with "${preferredTerm}" per organizational voice profile.`
          : rule.suggestion;
      findings.push({
        ruleId: rule.ruleId,
        category: rule.category,
        severity: 'error',
        matchedText,
        offset,
        length: matchedText.length,
        message: rule.message,
        suggestion,
      });
    }
  }

  let searchFrom = 0;
  while (searchFrom < text.length) {
    const idx = text.indexOf(EM_DASH_CHAR, searchFrom);
    if (idx === -1) break;
    findings.push({
      ruleId: 'punctuation-no-em-dash',
      category: 'em_dash',
      severity: 'error',
      matchedText: EM_DASH_CHAR,
      offset: idx,
      length: 1,
      message: 'Em dashes are disallowed in Mind Light public and exported prose.',
      suggestion: 'Replace with a comma, colon, parentheses, or separate sentence.',
    });
    searchFrom = idx + 1;
  }

  const bannedMap = collectBannedTerms(voiceProfile);
  for (const [termLower, suggestion] of bannedMap.entries()) {
    const re = new RegExp(`\\b${escapeRegExp(termLower)}\\b`, 'gi');
    for (const match of text.matchAll(re)) {
      const matchedText = match[0];
      findings.push({
        ruleId: `org-banned-term:${termLower.replace(/\s+/g, '-')}`,
        category: 'banned_terminology',
        severity: 'error',
        matchedText,
        offset: match.index ?? 0,
        length: matchedText.length,
        message: `Term "${matchedText}" conflicts with the organization's voice profile.`,
        suggestion,
      });
    }
  }

  if (voiceProfile?.perspective === 'third_person_org') {
    const firstMatch = /\b(?:we|our|ours|us)\b/i.exec(text);
    if (firstMatch) {
      const orgLabel = voiceProfile.orgName?.trim() || 'the organization';
      findings.push({
        ruleId: 'voice-perspective-third-person',
        category: 'perspective_mismatch',
        severity: 'warning',
        matchedText: firstMatch[0],
        offset: firstMatch.index,
        length: firstMatch[0].length,
        message: `First-person plural "${firstMatch[0]}" drifts from third-person institutional voice.`,
        suggestion: `Refer to "${orgLabel}" in the third person.`,
      });
    }
  } else if (voiceProfile?.perspective === 'first_person_plural') {
    const hasFirstPerson = /\b(?:we|our|ours|us)\b/i.test(text);
    const thirdMatch = /\bthe\s+(?:organization|agency|nonprofit)\b/i.exec(text);
    if (!hasFirstPerson && thirdMatch) {
      findings.push({
        ruleId: 'voice-perspective-first-person',
        category: 'perspective_mismatch',
        severity: 'warning',
        matchedText: thirdMatch[0],
        offset: thirdMatch.index,
        length: thirdMatch[0].length,
        message: `Distant phrasing "${thirdMatch[0]}" drifts from first-person plural ("we/our") voice.`,
        suggestion: 'Write in first-person plural ("we", "our") to match past grant narratives.',
      });
    }
  }

  findings.sort((a, b) => a.offset - b.offset || a.ruleId.localeCompare(b.ruleId));

  let errorCount = 0;
  let warningCount = 0;
  for (const f of findings) {
    if (f.severity === 'error') errorCount += 1;
    else warningCount += 1;
  }

  return {
    passed: errorCount === 0,
    errorCount,
    warningCount,
    findings,
  };
}
