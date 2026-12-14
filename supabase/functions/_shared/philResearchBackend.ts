import type {
  PhilEvidenceCitation,
  PhilEvidenceTrace,
  PhilSourceClass,
} from './philEvidenceTypes.ts';
import { sovereignGroundedWebSearch } from './sovereignWebSearch.ts';

/** Matches `PHIL_RESEARCH_TOOL_REGISTRY.web_grounded_search.authorityRank`. */
const WEB_GROUNDED_AUTHORITY_RANK = 40;

const normalizeText = (value: unknown) =>
  String(value || '')
    .trim()
    .replace(/\s+/g, ' ');

function parseResultsJson(rawText: string): Array<Record<string, unknown>> {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const body = cleaned.startsWith('{') ? cleaned : (cleaned.match(/\{[\s\S]*\}/)?.[0] ?? '');
  if (!body) return [];
  try {
    const parsed = JSON.parse(body) as { results?: unknown[] };
    return Array.isArray(parsed.results)
      ? parsed.results.filter((entry): entry is Record<string, unknown> =>
          Boolean(entry && typeof entry === 'object'),
        )
      : [];
  } catch {
    return [];
  }
}

export interface PhilResearchBackend {
  /** AWS Sovereign grounded public web discovery. */
  runGroundedQuery(params: { prompt: string; nonprofitName?: string | null }): Promise<{
    claims: string[];
    citations: PhilEvidenceCitation[];
    trace: PhilEvidenceTrace[];
  }>;
}

export function createSovereignGroundedResearchBackend(apiKey?: string): PhilResearchBackend {
  return {
    async runGroundedQuery({ prompt, nonprofitName }) {
      const query = normalizeText(prompt);
      if (!query) {
        return { claims: [], citations: [], trace: [] };
      }

      const result = await sovereignGroundedWebSearch({
        userText: `Research the best public sources for this nonprofit workflow request.\nNonprofit: ${nonprofitName || 'Unknown'}\nRequest: ${query}\n\nReturn strict JSON:\n{\n  "results": [\n    {\n      "title": "Source title",\n      "url": "https://example.org",\n      "claim": "One concrete claim from the source",\n      "sourceClass": "official|structured_public|grounded_fallback"\n    }\n  ]\n}`,
        json: true,
        apiKey: apiKey || undefined,
      });

      const rawResults = parseResultsJson(result.text);

      const citations = rawResults
        .map((entry, index) => ({
          id: `grounded:${index}:${normalizeText(entry.url || entry.title) || 'source'}`,
          label: normalizeText(entry.title) || 'Grounded source',
          url: normalizeText(entry.url) || null,
          fileKind: 'web source',
          sourceClass:
            normalizeText(entry.sourceClass) === 'official'
              ? ('official' as const)
              : normalizeText(entry.sourceClass) === 'structured_public'
                ? ('structured_public' as const)
                : ('grounded_fallback' as const),
          freshness: new Date().toISOString(),
        }))
        .filter((entry) => entry.url || entry.label);

      const claims = rawResults
        .map((entry) => normalizeText(entry.claim))
        .filter(Boolean)
        .slice(0, 4);

      return {
        claims,
        citations,
        trace: [
          {
            toolId: 'web_grounded_search',
            query,
            sourceClass: 'grounded_fallback' as PhilSourceClass,
            authorityRank: WEB_GROUNDED_AUTHORITY_RANK,
            confidence: citations.length > 0 ? 0.5 : 0.2,
            reason: 'Used sovereign grounded search as the fallback discovery layer.',
            citationsFound: citations.length,
          },
        ],
      };
    },
  };
}

/** Retained alias so `_shared/philPolicyEngine.ts` compiles unchanged. */
export const createGeminiGroundedResearchBackend = createSovereignGroundedResearchBackend;

/** When provider has no grounded search, return empty evidence. */
export function createNoopResearchBackend(): PhilResearchBackend {
  return {
    async runGroundedQuery() {
      return { claims: [], citations: [], trace: [] };
    },
  };
}
