import { Layers, LayoutGrid, LayoutTemplate, Rocket, Upload, UserCheck, Users } from 'lucide-react';
import { colors } from '@styles/tokens';

export const PROGRAMS_SETUP_THEME = {
  // One source for the emerald Programs accent (equals `#059669`). The progress
  // gradient keeps its lighter emerald stop; only the accent is consolidated onto
  // the token, so the rendered value is unchanged.
  accentColor: colors.successDark,
  progressFill: `linear-gradient(90deg, ${colors.successDark}, #34d399)`,
};

// ─── Tab Group Definitions ────────────────────────────────────────
// Three header-level groups in the Programs workspace tab bar: `Programs` (its
// directory and templates), `Campaigns` (org-level, general and program-linked)
// and `Beneficiaries` (enrolled + import). Both read in the Programs emerald accent
// (`colors.successDark`, equals `#059669` / DASHBOARD_TAB_ACCENTS['programs'])
// so the primary row matches the chrome header's left border. GroupedTabNav
// renders the groups as the header row and their children as the sub-tab row.
export const PROGRAM_TAB_GROUPS = [
  {
    id: 'programs',
    label: 'Programs',
    icon: Layers,
    color: colors.successDark,
    // `utility` is the hover / focus tooltip copy. GroupedTabNav already wraps any
    // child that has it in a UtilityTooltip, so a tab explains itself before you
    // click it. One descriptive sentence under ~90 characters, per the kit's copy
    // rule: say what the tab holds, never what it is worth.
    children: [
      {
        id: 'directory',
        label: 'Workspaces',
        icon: Layers,
        utility: 'Every program you run, each with its own workspace to open.',
      },
      {
        id: 'templates',
        label: 'Templates',
        icon: LayoutTemplate,
        utility: 'Prebuilt program shapes you can start from instead of a blank page.',
      },
      // COLLAPSED 2026-08-04, from six children to two.
      //
      // Forms, Campaigns, Outcomes & KPIs and Budget Allocation were all the same
      // shape: an org-level accordion listing every program and editing ONE at a
      // time. BudgetsTab and OutcomesTab each took `programs[]`, tracked an
      // `expandedId`, and linked back out via `navigateToProgramSpine`; FormsTab
      // took `programs[]` too. None of them was a portfolio view. They were the
      // program's own editors, hoisted to org level and duplicated.
      //
      // So the bar advertised six destinations for two real ones, and the four
      // extras made you pick a program from a list before doing anything anyway.
      // Each now lives inside the program it belongs to: outcomes and budget in
      // the spine editor, campaigns in the Finances section (via
      // `campaigns.program_id`), forms in the Records section.
      //
      // What stays is what is genuinely org-level: the directory of programs, and
      // the template library you create programs FROM.
    ],
  },
  {
    // ADDED 2026-08-13. Campaigns is org-level here, not per-program, and the
    // two are different things: `campaigns.program_id` is the distinction, null
    // for a general campaign and set for one funding a specific program. The
    // 2026-08-04 collapse above removed a per-program campaign accordion
    // hoisted to org level, and it was right to; what it left missing was the
    // home for GENERAL campaigns, which had only ever lived in a separate
    // workspace. Program-specific campaigns still live inside the program they
    // fund (`ProgramWorkspaceCampaignsTab`), so both levels are reachable.
    //
    // The standalone Campaigns dashboard tab stays. This is a second door onto
    // the same surface on purpose, because a campaign is a thing you reach for
    // from Programs as often as from the rail.
    id: 'campaigns',
    label: 'Campaigns',
    icon: Rocket,
    color: colors.successDark,
    children: [
      {
        id: 'overview',
        label: 'Overview',
        icon: Rocket,
        utility: 'Every campaign you are running, general or tied to one program.',
      },
    ],
  },
  {
    id: 'beneficiaries',
    label: 'Beneficiaries',
    icon: UserCheck,
    color: colors.successDark,
    children: [
      {
        id: 'enrolled',
        label: 'Enrolled',
        icon: Users,
        utility: 'People enrolled in your programs, and which program each one is in.',
      },
      {
        id: 'import',
        label: 'Import',
        icon: Upload,
        utility: 'Bring beneficiary records in from a spreadsheet and map the columns.',
      },
    ],
  },
];

/**
 * Board 11 preview cap: the Programs directory shows the first three program
 * cards above the fold, states how many more programs are hidden, and links the
 * full list via "Show all N" (D1.4c no-silent-caps contract).
 */
export const DIRECTORY_PREVIEW_CARDS = 3;

/**
 * Visible tab bar for Programs (`Programs | Beneficiaries`, with
 * `Workspaces | Templates` under `Programs` and `Enrolled` only under
 * `Beneficiaries` since Import is an action beside Enrolled).
 */
export const PROGRAM_BAR_TAB_GROUPS = [
  PROGRAM_TAB_GROUPS[0],
  {
    ...PROGRAM_TAB_GROUPS[2],
    children: [PROGRAM_TAB_GROUPS[2].children[0]],
  },
];

export const VISIBLE_PROGRAM_TAB_GROUPS = PROGRAM_BAR_TAB_GROUPS;

export const PROGRAM_RETIRED_TAB_HOMES: Readonly<Record<string, string>> = {
  import: 'enrolled',
};

export const PROGRAM_OFF_NAV_IDS: readonly string[] = [
  'campaigns',
  'overview',
  'case-builder',
  'quiet-phase',
  'timeline',
];

// ─── Portfolio (P1) Tab Groups ────────────────────────────────────
// Flag-gated (VITE_PROGRAMS_PORTFOLIO) consolidation: three single-child groups
// render as a clean 3-tab bar (GroupedTabNav shows no sub-row when no group has
// >1 child). Workspaces + Campaigns + Budget fold into Portfolio; Import becomes
// an action inside People. Same emerald accent as the classic nav.
export const PORTFOLIO_TAB_GROUPS = [
  {
    id: 'portfolio',
    label: 'Portfolio',
    icon: LayoutGrid,
    color: colors.successDark,
    children: [{ id: 'portfolio', label: 'Portfolio', icon: LayoutGrid }],
  },
  {
    id: 'templates',
    label: 'Templates',
    icon: LayoutTemplate,
    color: colors.successDark,
    children: [{ id: 'templates', label: 'Templates', icon: LayoutTemplate }],
  },
  // No `outcomes` entry: it was declared here with NO renderer branch in
  // ProgramsTabContent, so with the flag on the tab opened onto nothing. The
  // old OutcomesTab was deleted when outcomes moved into the per-program spine
  // (facts drawer); a portfolio-level outcomes view returns here WITH its
  // renderer or not at all.
  {
    id: 'people',
    label: 'People',
    icon: Users,
    color: colors.successDark,
    children: [{ id: 'people', label: 'People', icon: Users }],
  },
];

// ─── MOCK DATA ────────────────────────────────────────────────────
export const DEMO_PROGRAMS = [
  {
    id: 'demo-1',
    name: 'Community Food Pantry',
    status: 'active',
    description:
      'Weekly food distribution serving low-income families and individuals in the downtown corridor. Partners with 12 local farms and grocery outlets.',
    category: 'food',
    location: 'Downtown Center',
    frequency: 'Weekly',
    budget: 85000,
    staff_count: 4,
    beneficiaries_served: 1240,
    color: 'linear-gradient(90deg, #10b981, #059669)',
    cover_image_url: null,
  },
  {
    id: 'demo-2',
    name: 'Youth STEM Academy',
    status: 'active',
    description:
      'After-school coding, robotics, and science programs for underserved youth ages 10–17. Includes mentorship pairing with tech professionals.',
    category: 'education',
    location: 'Eastside Campus',
    frequency: 'Bi-Weekly',
    budget: 120000,
    staff_count: 8,
    beneficiaries_served: 340,
    color: 'linear-gradient(90deg, #3b82f6, #2563eb)',
    cover_image_url: null,
  },
  {
    id: 'demo-3',
    name: 'Mental Health First Aid',
    status: 'active',
    description:
      'Free community workshops teaching mental health awareness, crisis de-escalation, and resource navigation.',
    category: 'health',
    location: 'Multiple Sites',
    frequency: 'Monthly',
    budget: 65000,
    staff_count: 3,
    beneficiaries_served: 580,
    color: 'linear-gradient(90deg, #8b5cf6, #7c3aed)',
    cover_image_url: null,
  },
  {
    id: 'demo-4',
    name: 'Affordable Housing Navigator',
    status: 'planning',
    description:
      'A new initiative to help families navigate Section 8 vouchers, emergency rental assistance, and transitional housing.',
    category: 'housing',
    location: 'TBD',
    frequency: 'Weekly',
    budget: 45000,
    staff_count: 2,
    beneficiaries_served: null,
    color: 'linear-gradient(90deg, #f59e0b, #d97706)',
    cover_image_url: null,
  },
];
