/**
 * SOVEREIGN AI SERVICE - Secure Client
 * All calls route through `/api/ai` (Mind Light AWS Sovereign proxy).
 * Server credentials never leave AWS Secrets Manager; proxy requires a signed-in Supabase session.
 */

import { fetchAiProxyJson } from './aiProxyHeaders';

type SovereignAiTier = 'LOW_LATENCY' | 'HIGH_PRECISION';

type AiProxyCandidateResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: string;
};

async function requestSovereignAiText(
  tier: SovereignAiTier,
  prompt: string,
  jsonMode: boolean,
): Promise<string | null> {
  try {
    const response = await fetchAiProxyJson({
      action: 'generateContent',
      payload: {
        tier,
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: jsonMode ? { responseMimeType: 'application/json' } : {},
      },
    });

    if (!response.ok) {
      const errorBody = (await response.json()) as { error?: string };
      throw new Error(errorBody.error || 'Generation failed');
    }

    const data = (await response.json()) as AiProxyCandidateResponse;
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    return text ? text.trim() : null;
  } catch (error) {
    console.error('Sovereign AI Service Error:', error);
    return null;
  }
}

async function callSovereignAiJson(
  tier: SovereignAiTier,
  prompt: string,
): Promise<Record<string, unknown> | null> {
  const text = await requestSovereignAiText(tier, prompt, true);
  if (!text) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch (error) {
    console.error('Sovereign AI Service Error:', error);
    return null;
  }
}

/** Legacy score label used only to recognise persisted provider-failure rows. */
export const ANALYSIS_UNAVAILABLE_LABEL = 'Analyzing...';

type ComplianceAvailabilityCandidate =
  | {
      analysisUnavailable?: boolean;
      scoreLabel?: unknown;
      score_label?: unknown;
      [key: string]: unknown;
    }
  | null
  | undefined;

/**
 * True when a compliance report is the offline fallback rather than a real
 * result. Accepts both the in-memory shape and a row read back from the
 * database, which is why both spellings of the label are checked.
 */
export const isComplianceAnalysisUnavailable = (
  report: ComplianceAvailabilityCandidate,
): boolean => {
  if (!report) return false;
  if (report.analysisUnavailable === true) return true;
  const label = report.scoreLabel ?? report.score_label;
  return label === ANALYSIS_UNAVAILABLE_LABEL;
};

type ComplianceNonprofitRecord = {
  id?: string;
  name?: string;
  ein?: string;
  state?: string;
  [key: string]: unknown;
} | null;

type Compliance990Snapshot = {
  totalRevenue?: number;
  totalExpenses?: number;
  contributions?: number;
  grantIncome?: number;
  programRevenue?: number;
  eventRevenue?: number;
  programExpenses?: number;
  managementExpenses?: number;
  fundraisingExpenses?: number;
  cashOnHand?: number;
  netAssets?: number;
  grossReceipts?: number;
  eligibleForEZ?: boolean;
  [key: string]: unknown;
};

type GenerateComplianceAnalysisParams = {
  nonprofit: ComplianceNonprofitRecord;
  data990: Compliance990Snapshot;
  donations?: unknown[];
  _expenses?: Record<string, unknown>;
  _cashData?: Record<string, unknown>;
  contextSummary?: string;
};

/**
 * Generate Form 990 working-paper review prompts and draft Part III narrative.
 */
export const generateComplianceAnalysis = async ({
  nonprofit,
  data990,
  donations = [],
  _expenses = {},
  _cashData = {},
  contextSummary = '',
}: GenerateComplianceAnalysisParams): Promise<Record<string, unknown>> => {
  const prompt = `You are a nonprofit Form 990 working-paper drafting assistant. You do not decide compliance, audit risk, or legal sufficiency. The deterministic compliance engine owns those judgments.

ORGANIZATION DATA:
- Name: ${nonprofit?.name || 'Unknown'}
- EIN: ${nonprofit?.ein || 'Not provided'}
- State: ${nonprofit?.state || 'Unknown'}
- Total Revenue: $${data990?.totalRevenue?.toLocaleString() || 0}
- Total Expenses: $${data990?.totalExpenses?.toLocaleString() || 0}
- Total Contributions: $${data990?.contributions?.toLocaleString() || 0}
- Grant Income: $${data990?.grantIncome?.toLocaleString() || 0}
- Program Revenue: $${data990?.programRevenue?.toLocaleString() || 0}
- Event Revenue: $${data990?.eventRevenue?.toLocaleString() || 0}
- Program Expenses (est): $${data990?.programExpenses?.toLocaleString() || 0}
- Management Expenses (est): $${data990?.managementExpenses?.toLocaleString() || 0}
- Fundraising Expenses (est): $${data990?.fundraisingExpenses?.toLocaleString() || 0}
- Cash on Hand: $${data990?.cashOnHand?.toLocaleString() || 0}
- Net Assets: $${data990?.netAssets?.toLocaleString() || 0}
- Gross Receipts: $${data990?.grossReceipts?.toLocaleString() || 0}
- Total Donors: ${donations?.length || 0}
- Eligible for 990-EZ: ${data990?.eligibleForEZ ? 'Yes' : 'No'}
${contextSummary}

Prepare filing review prompts and draft working-paper content. Be specific to THIS organization's numbers. Do NOT be generic. Treat every suggestion as a review prompt, not a compliance finding.

Return EXACTLY this JSON structure:
{
  "riskFlags": [
    {
      "severity": "<high|medium|low>",
      "title": "<short title>",
      "detail": "<specific explanation referencing their actual numbers>",
      "irsReference": "<relevant IRC section or Form 990 line>"
    }
  ],
  "functionalExpenseAnalysis": {
    "programRatio": <number>,
    "managementRatio": <number>,
    "fundraisingRatio": <number>,
    "nationalAverage": { "program": 75, "management": 15, "fundraising": 10 },
    "rating": "<Excellent|Good|Fair|Below Average|Poor>",
    "commentary": "<1-2 sentences comparing their ratios to national averages>"
  },
  "partIIINarrative": "<A compelling 3-4 sentence program accomplishment statement suitable for Form 990 Part III. Write this as if you are the organization. Reference real dollar amounts and donor counts from the data.>",
  "lineCommentary": [
    {
      "line": "<e.g. Part I Line 12>",
      "label": "<field name>",
      "value": "<formatted value>",
      "insight": "<1 sentence plain-English explanation of what this number means and if it looks healthy>"
    }
  ],
  "recommendations": [
    {
      "priority": "<high|medium|low>",
      "title": "<short title>",
      "action": "<specific actionable step>",
      "impact": "<what happens if they do this>"
    }
  ],
  "scheduleRequirements": ["<list of 990 schedules they likely need to file based on data, e.g. Schedule A, Schedule B, Schedule D>"]
}

IMPORTANT RULES:
- Reference THEIR ACTUAL NUMBERS, not generic advice
- If revenue is $0, say they're pre-revenue and focus on setup recommendations
- Describe ratios as review prompts, not compliance findings
- If cash on hand is less than 3 months of expenses, flag it
- If they have no EIN, flag that as high priority
- Include at least 3 risk flags and 4 recommendations
- The Part III narrative should sound professional and specific: if organization context was provided, reference specific programs, events, grants, and people by name
- lineCommentary should cover the 6 most important 990 lines`;

  const result = await callSovereignAiJson('HIGH_PRECISION', prompt);

  if (!result) {
    const totalExpenses = data990?.totalExpenses ?? 0;
    const programExpenses = data990?.programExpenses ?? 0;
    const managementExpenses = data990?.managementExpenses ?? 0;
    const fundraisingExpenses = data990?.fundraisingExpenses ?? 0;
    return {
      analysisUnavailable: true,
      riskFlags: [],
      functionalExpenseAnalysis: {
        programRatio: totalExpenses > 0 ? Math.round((programExpenses / totalExpenses) * 100) : 0,
        managementRatio:
          totalExpenses > 0 ? Math.round((managementExpenses / totalExpenses) * 100) : 0,
        fundraisingRatio:
          totalExpenses > 0 ? Math.round((fundraisingExpenses / totalExpenses) * 100) : 0,
        nationalAverage: { program: 75, management: 15, fundraising: 10 },
        rating: 'Analyzing...',
        commentary: 'AI analysis temporarily unavailable.',
      },
      partIIINarrative: '',
      lineCommentary: [],
      recommendations: [],
      scheduleRequirements: [],
    };
  }

  return result;
};

type Form990NarrativeFinancials = {
  totalRevenue?: number;
  contributions?: number;
  programExpenses?: number;
  totalExpenses?: number;
};

type RewriteNarrativeParams = {
  narrative: string;
  tone?: string;
  instruction?: string;
  data990?: Form990NarrativeFinancials;
  contextSummary?: string;
};

/**
 * Rewrite a Form 990 Part III narrative with a specific tone or instruction.
 */
export const rewriteNarrative = async ({
  narrative,
  tone = 'professional',
  instruction = '',
  data990 = {},
  contextSummary = '',
}: RewriteNarrativeParams): Promise<string> => {
  const toneGuides: Record<string, string> = {
    professional:
      'Write in a formal, third-person professional tone suitable for an IRS filing. Use precise language and avoid colloquialisms.',
    warm: 'Write in a warm, first-person tone that conveys passion and heart. Make the reader feel the human impact.',
    data_driven:
      'Lead with specific numbers, dollar amounts, and metrics. Every sentence should reference a concrete data point.',
    concise: 'Be extremely concise - no more than 2-3 sentences total. Every word must count.',
  };

  const prompt = `You are a nonprofit compliance writing assistant. Rewrite the following Form 990 Part III program accomplishment narrative.

CURRENT NARRATIVE:
"${narrative}"

FINANCIAL DATA FOR ACCURACY:
- Total Revenue: $${data990?.totalRevenue?.toLocaleString() || 0}
- Total Contributions: $${data990?.contributions?.toLocaleString() || 0}
- Program Expenses: $${data990?.programExpenses?.toLocaleString() || 0}
- Total Expenses: $${data990?.totalExpenses?.toLocaleString() || 0}
${contextSummary}

TONE INSTRUCTIONS:
${toneGuides[tone] || toneGuides.professional}

${instruction ? `ADDITIONAL USER INSTRUCTION: ${instruction}` : ''}

RULES:
- Keep factual numbers accurate to the data provided
- Maintain the organization's identity and mission
- If organization context is provided, reference specific programs, events, and people by name
- The output must be suitable for Form 990 Part III
- Return ONLY the rewritten paragraph, nothing else`;

  const result = await requestSovereignAiText('HIGH_PRECISION', prompt, false);
  return result || narrative;
};
