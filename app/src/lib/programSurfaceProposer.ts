import {
  appendModuleToSurface,
  createProgramSurfaceModule,
  defaultModuleTitle,
  type ProgramSurfaceModuleType,
  type ProgramSurfaceV1,
} from './programSurfaceV1';

export type ProgramSurfaceProposalInput = {
  /** Plain-language description of what the program / nonprofit does. */
  description: string;
  /** Optional program name, used as the surface headline. */
  programName?: string;
  /**
   * Optional program category (the wizard enum: food, housing, environment,
   * ...). When set, category-typical tools are added even if the description
   * never used the matching keyword, so a food-security program still gets an
   * inventory tool. Never widens the closed module set.
   */
  category?: string;
  /**
   * Optional extra context (e.g. the spine's population / delivery-model text)
   * matched by the same keyword rules as the description.
   */
  contextText?: string;
  /** Injected uuid generator, so the proposer stays pure and testable. */
  makeId: () => string;
};

export type ProgramSurfaceProposal = {
  surface: ProgramSurfaceV1;
  /** One line per proposed tool explaining why it was suggested. */
  rationale: string[];
};

type ProposerRule = {
  type: ProgramSurfaceModuleType;
  title: string;
  keywords: string[];
  reason: string;
};

/**
 * Keyword rules mapping a described program to the tools that fit it. Ordered by
 * how load-bearing each tool tends to be for an operations-shaped nonprofit.
 */
const PROPOSER_RULES: ProposerRule[] = [
  {
    type: 'inventory_catalog',
    title: 'Inventory',
    keywords: [
      'food',
      'pantr',
      'inventor',
      'stock',
      'suppl',
      'suppl',
      'warehous',
      'distribut',
      'meal',
      'grocer',
      'good',
      'donation bin',
      'cloth',
    ],
    reason: 'you mentioned goods or supplies to track',
  },
  {
    type: 'volunteer_shifts',
    title: 'Volunteer shifts',
    keywords: ['volunteer', 'shift', 'roster', 'sign-up', 'signup', 'hours', 'staffing', 'crew'],
    reason: 'you mentioned volunteers or shifts',
  },
  {
    type: 'field_sites',
    title: 'Field sites',
    keywords: [
      'site',
      'locat',
      'field',
      'garden',
      'clean-up',
      'cleanup',
      'plant',
      'tree',
      'route',
      'neighbo',
      'territor',
      'shelter',
      'school',
      'campus',
      'partner site',
    ],
    reason: 'you mentioned locations or sites you serve',
  },
  {
    type: 'kpi_strip',
    title: 'Headline numbers',
    keywords: ['impact', 'metric', 'kpi', 'outcome', 'serv', 'goal', 'measur', 'number', 'track'],
    reason: 'you mentioned outcomes or numbers to track',
  },
  {
    type: 'staged_records',
    title: 'Case board',
    keywords: ['case', 'client', 'intake', 'caseload', 'enroll', 'referral', 'follow-up', 'stage'],
    reason: 'you described work that moves through stages',
  },
  {
    type: 'confidential_notes',
    title: 'Confidential notes',
    keywords: ['confidential', 'private', 'sensitive', 'survivor', 'domestic', 'advocate'],
    reason: 'you mentioned notes only some people should read',
  },
];

type CategoryHint = { type: ProgramSurfaceModuleType; reason: string };

/**
 * Per-category typical tools, added when the description did not already surface
 * them via keywords. Only categories with a clear operational shape are mapped;
 * community / advocacy / arts / other stay keyword-only (no obvious default),
 * falling back to Quick links when nothing matches. Hints only ADD from the
 * closed set; they never introduce a new module type.
 */
const CATEGORY_HINTS: Record<string, CategoryHint[]> = {
  food: [
    { type: 'inventory_catalog', reason: 'food programs usually track supplies in and out' },
    { type: 'kpi_strip', reason: 'to show families or meals served' },
  ],
  housing: [
    { type: 'field_sites', reason: 'housing and shelter work happens at sites' },
    { type: 'inventory_catalog', reason: 'to track supplies on hand' },
  ],
  environment: [
    { type: 'field_sites', reason: 'conservation happens at specific sites' },
    { type: 'volunteer_shifts', reason: 'this work is usually volunteer-driven' },
  ],
  health: [{ type: 'kpi_strip', reason: 'to track people served and outcomes' }],
  education: [
    { type: 'volunteer_shifts', reason: 'often mentor or volunteer driven' },
    { type: 'kpi_strip', reason: 'to track outcomes' },
  ],
  youth: [
    { type: 'volunteer_shifts', reason: 'often mentor or volunteer driven' },
    { type: 'kpi_strip', reason: 'to track outcomes' },
  ],
  workforce: [{ type: 'kpi_strip', reason: 'to track placements and outcomes' }],
};

const TITLE_BY_TYPE: Partial<Record<ProgramSurfaceModuleType, string>> = Object.fromEntries(
  PROPOSER_RULES.map((r) => [r.type, r.title]),
);

function titleForType(type: ProgramSurfaceModuleType): string {
  return TITLE_BY_TYPE[type] ?? defaultModuleTitle(type);
}

/**
 * Deterministic first-pass proposer: maps a plain-language description (and,
 * when known, the program category + spine context) to a ProgramSurfaceV1 draft.
 * It emits exactly the JSON contract an LLM proposer would, validated by the same
 * parseProgramSurfaceV1, so the client renders it and a later Phil turn can adopt
 * the identical shape. Keyword matches come first (in rule order); then any
 * category-typical tools not already present; then a Quick links fallback so a
 * human is never left with an empty proposal.
 */
export function proposeProgramSurface(input: ProgramSurfaceProposalInput): ProgramSurfaceProposal {
  const text = `${input.description} ${input.contextText ?? ''}`.toLowerCase();
  const rationale: string[] = [];
  const present = new Set<ProgramSurfaceModuleType>();
  let surface: ProgramSurfaceV1 | null = null;

  for (const rule of PROPOSER_RULES) {
    if (rule.keywords.some((keyword) => text.includes(keyword))) {
      surface = appendModuleToSurface(
        surface,
        createProgramSurfaceModule(rule.type, rule.title, input.makeId()),
      );
      present.add(rule.type);
      rationale.push(`${rule.title}: ${rule.reason}.`);
    }
  }

  const categoryKey = input.category?.trim().toLowerCase() ?? '';
  const hints = CATEGORY_HINTS[categoryKey] ?? [];
  for (const hint of hints) {
    if (present.has(hint.type)) continue;
    const title = titleForType(hint.type);
    surface = appendModuleToSurface(
      surface,
      createProgramSurfaceModule(hint.type, title, input.makeId()),
    );
    present.add(hint.type);
    rationale.push(`${title}: ${hint.reason}.`);
  }

  if (!surface) {
    surface = appendModuleToSurface(
      null,
      createProgramSurfaceModule('quick_links', defaultModuleTitle('quick_links'), input.makeId()),
    );
    rationale.push('Quick links: a simple starting point you can build on.');
  }

  const headline = input.programName?.trim();
  if (headline) {
    surface = { ...surface, headline };
  }

  // Notes proposed beside a board attach to it, so the panel can say which
  // row a note is about. Without a board the notes are about the tool itself.
  const board = surface.modules.find((m) => m.type === 'staged_records');
  if (board) {
    surface = {
      ...surface,
      modules: surface.modules.map((m) =>
        m.type === 'confidential_notes' ? { ...m, config: { ...m.config, for: board.id } } : m,
      ),
    };
  }

  return { surface, rationale };
}
