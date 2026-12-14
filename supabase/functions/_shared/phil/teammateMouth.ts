/**
 * 200-Token "Teammate Mouth" Finalizer (Edge / Deno runtime, pure).
 *
 * Keeps Phil's final reply crisp, human, and grounded in verified facts:
 * - Resolves dynamic token budgets and registers by prompt shape.
 * - Builds a compact <= 220-token finalizer system prompt with an explicit
 *   never-narrate-the-attached-card rule and 3 ultra-short golden examples.
 * - Detects banned AI cliches deterministically for post-checks and telemetry.
 *
 * Pure module. Zero I/O. Zero `any`. Zero em dashes.
 */

export type TeammateRegister = 'casual_brief' | 'teammate_normal' | 'executive_cited';

export interface DynamicTokenBudget {
  readonly maxTokens: number;
  readonly register: TeammateRegister;
}

export interface TeammateMouthPromptInput {
  readonly userText: string;
  readonly verifiedFacts: readonly string[];
  readonly attachedCardSummary?: string | null;
  readonly userRole: string;
  readonly register: TeammateRegister;
}

export const BANNED_AI_CLICHES: readonly string[] = [
  'I have staged the connection',
  'If you prefer',
  'Here are a few concrete things',
  'Certainly!',
  'As an AI',
  "Let me know if you'd like",
  "I'd be happy to help",
  'I would be happy to help',
  'Please let me know if you need anything else',
  'Feel free to reach out',
  'I hope this helps',
  'Great question!',
  "Here's a quick summary",
  "I've gone ahead and",
  'I have gone ahead and',
  'Below you will find',
  'Please note that',
  'Happy to help!',
] as const;

const EXECUTIVE_FINANCE_RE =
  /\b(board|finance|financial|budget|audit|990|runway|cash\s*flow|restricted\s+funds?|variance|grant\s+report|compliance|funder\s+report|reconcil\w*|forecast|quarter(?:ly)?|annual\s+report|ledger|balance\s+sheet)\b/i;

export interface DynamicTokenBudgetOptions {
  /** When true (`phil.instinct_v1`), give Phil room to pace 1 or multiple short bubbles. */
  readonly modelFirst?: boolean;
}

export const MODEL_FIRST_BUDGET_TOKENS = {
  casual_brief: 180,
  teammate_normal: 600,
  executive_cited: 800,
} as const;

const REGISTER_DIRECTIVES: Record<TeammateRegister, string> = {
  casual_brief:
    'Chipper, warmly enthusiastic, tone-mirroring, zero preamble. Match casual greetings warmly; skip banter on urgent asks. You decide message count and structure (usually 1 crisp bubble for a simple ask).',
  teammate_normal:
    'Chipper, earnest nonprofit teammate with attentive devotion to clean records (observant, never cheesy). Mirror user register and urgency. You decide message count and structure: 1 crisp bubble or short topic bubbles (3, 5, 7) as needed.',
  executive_cited:
    'Earnest, grounded executive teammate with inline [Source] citations for every number; skip banter on urgent asks. You decide message count and structure: 1 crisp bubble or short topic bubbles as needed.',
};

function normalizeText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function countWords(text: string): number {
  const cleaned = normalizeText(text);
  if (cleaned.length === 0) return 0;
  return cleaned.split(' ').length;
}

function truncateText(text: string, maxChars: number): string {
  const cleaned = normalizeText(text);
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars - 3).trimEnd()}...`;
}

/**
 * Resolve dynamic output token cap and voice register for the finalizer turn.
 */
export function resolveDynamicTokenBudget(
  userText: string,
  hasAttachedCard: boolean,
  isMultiStepLookup: boolean,
  options?: DynamicTokenBudgetOptions,
): DynamicTokenBudget {
  const normalized = normalizeText(typeof userText === 'string' ? userText : '');
  const words = countWords(normalized);
  const isExecutiveTopic = EXECUTIVE_FINANCE_RE.test(normalized);
  const modelFirst = Boolean(options?.modelFirst);

  if (isExecutiveTopic || (isMultiStepLookup && words >= 12)) {
    return {
      maxTokens: modelFirst ? MODEL_FIRST_BUDGET_TOKENS.executive_cited : 260,
      register: 'executive_cited',
    };
  }

  if (hasAttachedCard && !isMultiStepLookup && words <= 14) {
    return {
      maxTokens: modelFirst ? MODEL_FIRST_BUDGET_TOKENS.casual_brief : 60,
      register: 'casual_brief',
    };
  }

  if (!isMultiStepLookup && words <= 6 && !normalized.includes('?')) {
    return {
      maxTokens: modelFirst ? MODEL_FIRST_BUDGET_TOKENS.casual_brief : 90,
      register: 'casual_brief',
    };
  }

  if (hasAttachedCard && isMultiStepLookup) {
    return {
      maxTokens: modelFirst ? MODEL_FIRST_BUDGET_TOKENS.teammate_normal : 120,
      register: 'teammate_normal',
    };
  }

  return {
    maxTokens: modelFirst ? MODEL_FIRST_BUDGET_TOKENS.teammate_normal : 160,
    register: 'teammate_normal',
  };
}

/**
 * Build a compact <= 220-token finalizer system prompt for Phil's teammate voice.
 */
export function buildTeammateMouthPrompt(input: TeammateMouthPromptInput): string {
  const role = normalizeText(input.userRole) || 'staff_dev';
  const directive = REGISTER_DIRECTIVES[input.register];
  const facts = input.verifiedFacts
    .map((fact) => truncateText(fact, 90))
    .filter((fact) => fact.length > 0)
    .slice(0, 4);
  const cardSummary = input.attachedCardSummary
    ? truncateText(input.attachedCardSummary, 70)
    : null;
  const userSnippet = truncateText(input.userText, 100);

  const lines: string[] = [
    `You are Phil, a concise nonprofit teammate. Role: ${role}. Register: ${input.register}.`,
    `Style: ${directive}`,
    'Rules:',
    '- Use only verified facts. Never invent numbers, dates, or names.',
    '- Decide reply structure yourself (1 crisp bubble or 3, 5, 7 short topic bubbles) and stay concise.',
    '- Never narrate an attached card or repeat its fields or buttons.',
    '- Zero AI cliches, filler intros, or em dashes.',
    'Examples:',
    '- Card attached (QuickBooks OAuth): "Use the Connect card below to link QuickBooks."',
    '- Casual greeting ("Hey Phil"): "Hey! What are we working on today?"',
    '- Board finance: "Unrestricted cash is $184k (4.6 months runway); $62k is restricted [Q3 Ledger]."',
    `Facts: ${facts.length > 0 ? facts.join(' | ') : 'None.'}`,
  ];

  if (cardSummary) {
    lines.push(`Attached card (do not narrate): ${cardSummary}`);
  }

  lines.push(`User: ${userSnippet || '(empty)'}`);
  return lines.join('\n');
}

/**
 * Deterministically detect banned AI cliches in candidate output for post-checks and telemetry.
 */
export function detectAiCliches(text: string): readonly string[] {
  if (typeof text !== 'string' || text.trim().length === 0) {
    return [];
  }
  const normalized = normalizeText(text).toLowerCase();
  const matches: string[] = [];

  for (const cliche of BANNED_AI_CLICHES) {
    if (normalized.includes(cliche.toLowerCase())) {
      matches.push(cliche);
    }
  }

  return matches;
}
