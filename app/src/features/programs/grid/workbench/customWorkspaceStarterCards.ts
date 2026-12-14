/**
 * Selects starter card widgets and contextual recommendations for a custom workspace
 * by combining the workspace's name intent with the nonprofit's mission, category,
 * beneficiaries, program categories, enrollment, intake queue, and cross-domain cards
 * (`grants.deadlines`, `finances.runway`, `finances.budgets`, `donors.today`).
 */
import type { CardRegistry, LayoutSeed } from '@features/widgets';

export interface RecommendedWorkspaceCard {
  key: string;
  title: string;
  reason: string;
}

export interface NonprofitStarterContext {
  workspaceName: string;
  orgName?: string | null;
  orgMission?: string | null;
  orgCategory?: string | null;
  programCategories?: readonly string[];
  programCount: number;
  pendingFieldReportCount: number;
  hasActiveEnrollment: boolean;
}

export interface CustomWorkspaceStarterPlan {
  seeds: readonly LayoutSeed[];
  recommended: readonly RecommendedWorkspaceCard[];
  subtitle: string;
  briefSentence: string;
}

interface ArchetypeRule {
  pattern: RegExp;
  seeds: readonly string[];
  recommended: ReadonlyArray<{ key: string; reason: string }>;
  focusSummary: string;
}

const ARCHETYPES: readonly ArchetypeRule[] = [
  {
    pattern:
      /\b(case|cases|caseload|intake|triage|referral|client|resident|household|social[\s-]?work|eligib)\b/i,
    seeds: ['intake', 'enrolled', 'waitlist', 'people'],
    recommended: [
      { key: 'finances.budgets', reason: 'Check remaining assistance budget by program' },
      { key: 'grants.deadlines', reason: 'Keep grant obligations aligned with active caseloads' },
      { key: 'directory', reason: 'Track active programs and assigned leads' },
      { key: 'reports', reason: 'Keep funder deliverables tied to caseloads' },
    ],
    focusSummary: 'client intake, active enrollments, and waitlist movement',
  },
  {
    pattern:
      /\b(food|meal|pantry|grocer|hunger|nutrition|kitchen|shelter|housing|homeless|eviction|relief|disaster)\b/i,
    seeds: ['enrolled', 'intake', 'waitlist', 'finances.budgets'],
    recommended: [
      { key: 'directory', reason: 'Manage service sites and program status' },
      { key: 'people', reason: 'Directory of households and participants served' },
      { key: 'funding', reason: 'See which grants cover direct distribution' },
      { key: 'grants.deadlines', reason: 'Upcoming grant deadlines supporting distribution' },
      { key: 'stories', reason: 'Capture field impact notes for funders' },
    ],
    focusSummary: 'participant demand, intake placement, and program budgets',
  },
  {
    pattern:
      /\b(grant|grants|funder|foundation|proposal|rfp|award|obligation|audit|compliance|verif|990|report|board)\b/i,
    seeds: ['grants.deadlines', 'reports', 'funding', 'finances.budgets'],
    recommended: [
      { key: 'finances.runway', reason: 'Verify unrestricted cash runway alongside awards' },
      { key: 'enrolled', reason: 'Verify active enrollment figures for reports' },
      { key: 'stories', reason: 'Pull grounded program outcomes into narratives' },
      { key: 'portfolio', reason: 'Review cross-program delivery scope' },
    ],
    focusSummary: 'grant deadlines, funder reports, and budget alignment',
  },
  {
    pattern:
      /\b(donor|donors|steward|major[\s-]?gift|giving|campaign|appeal|gala|event|outreach|comms|story|stories)\b/i,
    seeds: ['donors.today', 'stories', 'funding', 'enrolled'],
    recommended: [
      { key: 'directory', reason: 'Public-ready program blurbs and Giving Map status' },
      { key: 'reports', reason: 'Upcoming impact milestones to share with supporters' },
      { key: 'finances.budgets', reason: 'Program budget vs actuals for donor briefs' },
      { key: 'people', reason: 'Recent participant reach across programs' },
    ],
    focusSummary: 'donor stewardship, impact stories, and funding coverage',
  },
  {
    pattern: /\b(financ|budget|cash|runway|payroll|expense|accounting|treasur|ledger|disburse)\b/i,
    seeds: ['finances.runway', 'finances.budgets', 'funding', 'reports'],
    recommended: [
      { key: 'grants.deadlines', reason: 'Track upcoming grant reporting and award dates' },
      { key: 'enrolled', reason: 'Compare spending against active enrollment' },
      { key: 'portfolio', reason: 'Program-by-program financial footprint' },
      { key: 'openings', reason: 'Check staffing ownership on funded lines' },
    ],
    focusSummary: 'cash runway, program budgets, and grant allocations',
  },
  {
    pattern:
      /\b(staff|team|volunteer|mentor|youth|school|tutor|college|educat|clinic|health|mental|counsel|art|garden|workforce|job)\b/i,
    seeds: ['enrolled', 'people', 'directory', 'finances.budgets'],
    recommended: [
      { key: 'intake', reason: 'Place new sign-ups into active cohorts' },
      { key: 'waitlist', reason: 'Promote waitlisted participants as spots open' },
      { key: 'grants.deadlines', reason: 'Upcoming grant deadlines tied to youth and family work' },
      { key: 'openings', reason: 'Ensure every active program has a named lead' },
    ],
    focusSummary: 'active cohorts, participant rosters, and program budgets',
  },
];

const FALLBACK_CANDIDATES: readonly string[] = [
  'enrolled',
  'directory',
  'finances.budgets',
  'funding',
  'intake',
  'people',
  'reports',
  'waitlist',
];

function resolveFallbackRule(ctx: NonprofitStarterContext): {
  seeds: readonly string[];
  recommended: ReadonlyArray<{ key: string; reason: string }>;
  focusSummary: string;
} {
  const orgSignals = [
    ctx.orgCategory,
    ctx.orgMission,
    ctx.orgName,
    ...(ctx.programCategories ?? []),
  ]
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .join(' ');

  for (const rule of ARCHETYPES) {
    if (orgSignals && rule.pattern.test(orgSignals)) {
      return rule;
    }
  }

  if (ctx.programCount === 0) {
    return {
      seeds: ['templates', 'directory', 'finances.budgets', 'grants.deadlines'],
      recommended: [
        { key: 'intake', reason: 'Triage new sign-ups as programs launch' },
        { key: 'funding', reason: 'Link grants and restricted funds to programs' },
        { key: 'finances.runway', reason: 'Keep cash runway visible alongside new programs' },
        { key: 'reports', reason: 'Track upcoming funder reporting dates' },
      ],
      focusSummary: 'program setup templates, budgets, and grant deadlines',
    };
  }

  return {
    seeds: ['enrolled', 'directory', 'finances.budgets', 'funding'],
    recommended: [
      { key: 'intake', reason: 'Review new sign-ups waiting for placement' },
      { key: 'grants.deadlines', reason: 'Keep grant deadlines visible alongside delivery' },
      { key: 'reports', reason: 'Track funder deliverables across programs' },
      { key: 'stories', reason: 'Collect grounded program stories from the record' },
    ],
    focusSummary: 'active enrollments, program directory, and funding health',
  };
}

export function buildCustomWorkspaceStarterPlan(
  ctx: NonprofitStarterContext,
  registry: CardRegistry,
): CustomWorkspaceStarterPlan {
  const trimmedName = ctx.workspaceName.trim() || 'Workspace';
  const matched =
    ARCHETYPES.find((rule) => rule.pattern.test(trimmedName)) ?? resolveFallbackRule(ctx);

  const validKeys = (keys: readonly string[]) => keys.filter((key) => registry.modules.has(key));

  const seeds = validKeys(matched.seeds);
  const seedSet = new Set(seeds);
  if (seeds.length < 4) {
    for (const candidate of FALLBACK_CANDIDATES) {
      if (seeds.length >= 4) break;
      if (!seedSet.has(candidate) && registry.modules.has(candidate)) {
        seeds.push(candidate);
        seedSet.add(candidate);
      }
    }
  }

  const recommended: RecommendedWorkspaceCard[] = [];
  for (const rec of matched.recommended) {
    if (seedSet.has(rec.key)) continue;
    const mod = registry.modules.get(rec.key);
    if (!mod) continue;
    recommended.push({
      key: rec.key,
      title: mod.card.title,
      reason: rec.reason,
    });
  }

  const orgSuffix = ctx.orgName?.trim() ? ` at ${ctx.orgName.trim()}` : '';
  return {
    seeds,
    recommended,
    subtitle: `Dedicated workspace for ${trimmedName}${orgSuffix}.`,
    briefSentence: `Starter cards matched to ${trimmedName} (${matched.focusSummary}). Add recommended widgets above, arrange the grid, or ask Phil to build one.`,
  };
}
