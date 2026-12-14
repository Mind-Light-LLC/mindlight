import type React from 'react';
import { semantic, tint, workspaceAccent } from '@styles/palette';
import {
  normalizeBlockPillarAccent,
  type PhilBlockPillarAccent,
} from '../../runtime/assistant-session/boundBlocksClient';

export type { PhilBlockPillarAccent };

/**
 * Canonical pillar accent hex values for accented in-chat blocks.
 * Sourced strictly from `@styles/palette` (zero raw hex literals):
 * - financials: Finance green (`#22c55e`)
 * - donors: Donors rose (`#db2777`)
 * - grants: Grants purple (`#9b59b6`)
 * - programs: Programs blue (`#3b82f6`)
 * - compliance: Compliance teal (`#0f766e`)
 */
export const PILLAR_ACCENT_HEX: Record<PhilBlockPillarAccent, string> = {
  financials: workspaceAccent.financials,
  donors: workspaceAccent.donors,
  grants: workspaceAccent.grants,
  programs: semantic.info,
  compliance: workspaceAccent.verification,
};

export const DOMAIN_ACCENT_HEX: Readonly<Record<string, string>> = {
  ...PILLAR_ACCENT_HEX,
  cases: semantic.info,
  verification: workspaceAccent.verification,
  auditing: workspaceAccent.verification,
  campaigns: workspaceAccent.campaigns,
  events: workspaceAccent.events,
  volunteers: workspaceAccent.volunteers,
  team: workspaceAccent.team,
  map: workspaceAccent.map,
  home: workspaceAccent.home,
  settings: workspaceAccent.settings,
  phil: workspaceAccent.phil,
};

export interface ResolvedBlockDomainAccent {
  domain: string;
  hex: string;
  soft: string;
  border: string;
}

export interface DomainAccentSource {
  accent?: unknown;
  room?: unknown;
  target?: unknown;
  action?: { targetTab?: unknown; target?: unknown } | null;
  provider?: unknown;
  stepKey?: unknown;
}

const KEYWORD_DOMAIN_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /\b(quickbooks|plaid|stripe|billcom|expensify|accounting|budget|financ|ledger|bank)\b|connect_accounting|financials/i,
    'financials',
  ],
  [/\b(salesforce|hubspot|mailchimp|donor|crm|gift|giving)\b/i, 'donors'],
  [/\b(submittable|grant|candid|loi|funder)\b/i, 'grants'],
  [/\b(program|case|intake|beneficiar|participant)\b/i, 'programs'],
  [/\b(verif|audit|compliance|eligibility)\b/i, 'verification'],
  [/\b(campaign|appeal)\b/i, 'campaigns'],
  [/\b(event|rsvp|ticket)\b/i, 'events'],
  [/\b(volunteer|shift)\b/i, 'volunteers'],
];

function normalizeDomainToken(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return undefined;
  const root = trimmed.split(':')[0] ?? '';
  if (root in DOMAIN_ACCENT_HEX) return root;
  for (const [pattern, domain] of KEYWORD_DOMAIN_RULES) {
    if (pattern.test(trimmed)) return domain;
  }
  return undefined;
}

export function resolveDomainAccentHex(domain: unknown): string | undefined {
  const key = normalizeDomainToken(domain);
  return key ? DOMAIN_ACCENT_HEX[key] : undefined;
}

export function resolveBlockDomainAccent(
  source: DomainAccentSource,
): ResolvedBlockDomainAccent | undefined {
  const candidates: unknown[] = [
    source.accent,
    source.room,
    source.action?.targetTab,
    source.action?.target,
    source.target,
    source.provider,
    source.stepKey,
  ];
  for (const candidate of candidates) {
    const domain = normalizeDomainToken(candidate);
    if (domain) {
      const hex = DOMAIN_ACCENT_HEX[domain];
      return {
        domain,
        hex,
        soft: tint(hex, 0.12),
        border: tint(hex, 0.28),
      };
    }
  }
  return undefined;
}

export function domainAccentStyleVars(
  resolved: ResolvedBlockDomainAccent | string | undefined,
): React.CSSProperties {
  const hex = typeof resolved === 'string' ? resolveDomainAccentHex(resolved) : resolved?.hex;
  if (!hex) return {};
  return {
    '--phil-block-accent': hex,
    '--phil-block-accent-soft': tint(hex, 0.12),
    '--phil-block-accent-border': tint(hex, 0.28),
  } as React.CSSProperties;
}

const CITATION_KIND_TO_PILLAR: Readonly<Record<string, PhilBlockPillarAccent>> = {
  grant: 'grants',
  grant_application: 'grants',
  grant_opportunity: 'grants',
  grant_allocation: 'grants',
  opportunity: 'grants',
  foundation: 'grants',
  past_answer: 'grants',
  financial: 'financials',
  financials: 'financials',
  transaction: 'financials',
  fund: 'financials',
  budget: 'financials',
  donation: 'donors',
  donor: 'donors',
  program: 'programs',
  outcome: 'programs',
  compliance: 'compliance',
  verification: 'compliance',
  audit: 'compliance',
  filing: 'compliance',
};

const PILLAR_TEXT_RULES: ReadonlyArray<readonly [RegExp, PhilBlockPillarAccent]> = [
  [
    /\b(?:compliance|filings?|990(?:-?[a-z]+)?|irs|audits?|verifications?|tax(?:-exempt)?|bylaws?|board\s+minutes|eligibility|registrations?|charitable\s+trust)\b/i,
    'compliance',
  ],
  [
    /\b(?:grants?|funders?|foundations?|lois?|rfps?|nofos?|grant\s+opportunities?|proposals?|submittable|candid)\b/i,
    'grants',
  ],
  [
    /\b(?:financ(?:e|es|ial|ials)|budgets?|funds?|runway|burn(?:\s+rate)?|cash(?:\s+flow)?|balances?|revenues?|expenses?|transactions?|ledgers?|accounts?|quickbooks|plaid|stripe|receipts?|invoices?|payroll)\b/i,
    'financials',
  ],
  [
    /\b(?:donors?|donations?|gifts?|giving|pledges?|households?|constituents?|stewardship|appeals?|salesforce|hubspot|mailchimp)\b/i,
    'donors',
  ],
  [
    /\b(?:programs?|beneficiar(?:y|ies)|participants?|outcomes?|enrollments?|attendance|cases?|intakes?|cohorts?|workshops?)\b/i,
    'programs',
  ],
];

export interface PillarAccentBlockInput {
  accent?: unknown;
  citations?: ReadonlyArray<unknown> | null;
  caption?: unknown;
  title?: unknown;
  columns?: ReadonlyArray<unknown> | null;
}

function inferPillarFromCitations(
  citations: ReadonlyArray<unknown> | null | undefined,
): PhilBlockPillarAccent | undefined {
  if (!Array.isArray(citations)) return undefined;
  for (const item of citations) {
    if (!item || typeof item !== 'object') continue;
    const kind = (item as { kind?: unknown }).kind;
    if (typeof kind !== 'string') continue;
    const matched = CITATION_KIND_TO_PILLAR[kind.trim().toLowerCase()];
    if (matched) return matched;
  }
  return undefined;
}

function inferPillarFromText(text: string): PhilBlockPillarAccent | undefined {
  const cleaned = text.replace(/[*_`]+/g, ' ').trim();
  if (!cleaned) return undefined;
  for (const [pattern, pillar] of PILLAR_TEXT_RULES) {
    if (pattern.test(cleaned)) return pillar;
  }
  return undefined;
}

export function readBlockPillarAccent(
  block: PillarAccentBlockInput,
): PhilBlockPillarAccent | undefined {
  const explicit = normalizeBlockPillarAccent(block.accent);
  if (explicit) return explicit;

  const fromCitations = inferPillarFromCitations(block.citations);
  if (fromCitations) return fromCitations;

  if (typeof block.caption === 'string') {
    const fromCaption = inferPillarFromText(block.caption);
    if (fromCaption) return fromCaption;
  }

  if (typeof block.title === 'string') {
    const fromTitle = inferPillarFromText(block.title);
    if (fromTitle) return fromTitle;
  }

  if (Array.isArray(block.columns) && block.columns.length > 0) {
    const headerText = block.columns.filter((c): c is string => typeof c === 'string').join(' ');
    const fromColumns = inferPillarFromText(headerText);
    if (fromColumns) return fromColumns;
  }

  return undefined;
}

export function pillarAccentStyleVars(accent: PhilBlockPillarAccent): React.CSSProperties {
  return {
    '--phil-block-accent': PILLAR_ACCENT_HEX[accent],
  } as React.CSSProperties;
}
