import type { AudienceRoleKey } from './positionPersonasData';

export type SolutionSlug = 'nonprofits' | 'funders' | 'communities';

export interface SolutionPillar {
  eyebrow: string;
  title: string;
  body: string;
  highlight: string;
}

export interface SolutionWorkflowStep {
  step: string;
  title: string;
  detail: string;
}

export interface SolutionPageSpec {
  slug: SolutionSlug;
  navTitle: string;
  navSub: string;
  eyebrow: string;
  headline: string;
  subhead: string;
  primaryCta: { label: string; kind: 'schedule' | 'login' | 'text-phil' };
  secondaryCta: { label: string; to: string };
  showcaseKind: 'workspace' | 'phone';
  showcaseRole: AudienceRoleKey;
  pillarsHeading: string;
  pillars: readonly [SolutionPillar, SolutionPillar, SolutionPillar];
  workflowEyebrow: string;
  workflowTitle: string;
  workflowSub: string;
  workflowSteps: readonly [SolutionWorkflowStep, SolutionWorkflowStep, SolutionWorkflowStep];
}

export const SOLUTION_PAGES: Record<SolutionSlug, SolutionPageSpec> = {
  nonprofits: {
    slug: 'nonprofits',
    navTitle: 'For Nonprofits',
    navSub: 'Grants, donors, programs, events, and finances on one record.',
    eyebrow: 'SOLUTIONS · FOR NONPROFITS & BOARDS',
    headline: 'One governed workspace for your entire mission.',
    subhead:
      'Replace fragmented donor databases, grant trackers, and spreadsheets with one live record where Phil drafts, reconciles, and pauses for leader sign-off.',
    primaryCta: { label: 'Schedule a meeting', kind: 'schedule' },
    secondaryCta: { label: 'Sign in to workspace', to: '/login' },
    showcaseKind: 'workspace',
    showcaseRole: 'staff',
    pillarsHeading: 'How Mind Light helps nonprofits & boards',
    pillars: [
      {
        eyebrow: 'GRANTS & MEMORY',
        title: 'Cited drafts, never hallucinations',
        body: 'Phil indexes your Form 990s, award agreements, and program logs so every grant narrative and board packet links straight to its source.',
        highlight: '19 citations verified per draft',
      },
      {
        eyebrow: 'FINANCES & RESTRICTIONS',
        title: 'Restricted funds stay protected',
        body: 'Live read-only Plaid and QuickBooks sync keeps operating runway and restricted grant classes reconciled without monthly CSV tie-outs.',
        highlight: 'Zero silent sends or unapproved moves',
      },
      {
        eyebrow: 'DONORS, EVENTS & BOARD',
        title: 'One record across every stakeholder',
        body: 'Draft 48-hour donor thank-yous, launch events with Apple Wallet passes, and give board members read-only packet clarity.',
        highlight: 'Free forever on Standard',
      },
    ],
    workflowEyebrow: 'GOVERNED IN PRACTICE',
    workflowTitle: 'Phil prepares the work. Named leaders hold final sign-off.',
    workflowSub:
      'From grant submissions to community supper launches, every external action pauses for explicit human approval.',
    workflowSteps: [
      {
        step: '01',
        title: 'Phil pulls your live record',
        detail:
          'Reads verified financials, program attendance, and past award files automatically.',
      },
      {
        step: '02',
        title: 'Drafts with inline citations',
        detail: 'Prepares the grant packet, donor outreach, or event pass without re-keying data.',
      },
      {
        step: '03',
        title: 'Pauses for leader approval',
        detail:
          'Executive Director or Treasurer reviews, edits, and approves before anything leaves.',
      },
    ],
  },

  funders: {
    slug: 'funders',
    navTitle: 'For Funders',
    navSub: 'Live grantee standing, drawdowns, and corporate matching.',
    eyebrow: 'SOLUTIONS · FOR FOUNDATIONS & CORPORATE CSR',
    headline: 'Verified grantee clarity without reporting fatigue.',
    subhead:
      'Track real-time 501(c)(3) standing, drawdown milestones, and employee matching directly from the same governed record nonprofits already run.',
    primaryCta: { label: 'Schedule a meeting', kind: 'schedule' },
    secondaryCta: { label: 'Sign in to workspace', to: '/login' },
    showcaseKind: 'workspace',
    showcaseRole: 'foundations',
    pillarsHeading: 'How Mind Light helps foundations & corporate teams',
    pillars: [
      {
        eyebrow: 'STANDING & COMPLIANCE',
        title: 'Continuous 501(c)(3) & state verification',
        body: 'Check IRS tax-exempt standing, CA AB 488 status, and Form 990 filings in real time before releasing any tranche or corporate match.',
        highlight: 'Verified continuously, not once a year',
      },
      {
        eyebrow: 'DRAWDOWNS & OUTCOMES',
        title: 'Live milestones tied to source files',
        body: 'Replace static quarterly PDFs with citation-backed outcome metrics and restricted spend progress approved by the grantee.',
        highlight: 'Zero duplicate grantee portals',
      },
      {
        eyebrow: 'CORPORATE CSR & MATCHING',
        title: 'Seamless employee giving & volunteering',
        body: 'Connect Benevity or Every.org giving directly to verified local nonprofits with instant receipts and audit-ready impact reports.',
        highlight: '100% audit trail from gift to program',
      },
    ],
    workflowEyebrow: 'PORTFOLIO CLARITY',
    workflowTitle: 'Every grant tranche backed by live, consented grantee records.',
    workflowSub:
      'Nonprofits stay in control of what they share, while program officers and CSR leads get instant verification.',
    workflowSteps: [
      {
        step: '01',
        title: 'Confirm standing instantly',
        detail: 'Phil checks IRS 501(c)(3) and state registry status before every award cycle.',
      },
      {
        step: '02',
        title: 'Review cited impact milestones',
        detail: 'Inspect grantee-approved program outcomes and restricted drawdown progress live.',
      },
      {
        step: '03',
        title: 'Approve renewals & matches',
        detail:
          'Sign off on next tranches or employee match batches with complete audit provenance.',
      },
    ],
  },

  communities: {
    slug: 'communities',
    navTitle: 'For Communities',
    navSub: 'Apple Wallet passes, Every.org giving, and 2-way iMessage with Phil.',
    eyebrow: 'SOLUTIONS · FOR DONORS, VOLUNTEERS & NEIGHBORS',
    headline: 'No portals to remember. Just text Phil.',
    subhead:
      'Give donors, volunteers, and neighborhood families a direct iMessage thread with Phil for Every.org giving, 1-tap Apple Wallet passes, and live shift updates.',
    primaryCta: { label: 'Text Phil', kind: 'text-phil' },
    secondaryCta: { label: 'Schedule a meeting', to: '/pricing' },
    showcaseKind: 'phone',
    showcaseRole: 'donors_volunteers',
    pillarsHeading: 'How Mind Light serves communities',
    pillars: [
      {
        eyebrow: 'EVERY.ORG IN IMESSAGE',
        title: 'Give in seconds with 0% platform fee',
        body: 'Support any verified 501(c)(3) via Apple Pay, card, or DAF right inside iMessage with an instant tax-deductible IRS receipt.',
        highlight: '100% of every gift goes to the mission',
      },
      {
        eyebrow: 'LIVE APPLE WALLET PASSES',
        title: 'One-tap check-in for events & services',
        body: 'Volunteers and neighbors keep a live .pkpass in Apple Wallet that updates automatically with shift times, supper tables, or pantry pickups.',
        highlight: 'No app download or password required',
      },
      {
        eyebrow: '2-WAY PHIL ON IMESSAGE',
        title: 'Human-warm updates that stay private',
        body: 'Ask Phil about upcoming shifts, RSVP with a quick reply, or get private bilingual reminders synced directly to the nonprofit’s workspace.',
        highlight: 'Private by design, synced live',
      },
    ],
    workflowEyebrow: 'ZERO-FRICTION ACCESS',
    workflowTitle: 'Meet people where they already are: Messages and Apple Wallet.',
    workflowSub:
      'Whether someone is donating $150 to a community supper or picking up groceries for their family, it takes one text.',
    workflowSteps: [
      {
        step: '01',
        title: 'Text Phil from iMessage',
        detail: 'Verify your number once to connect directly with your local organization.',
      },
      {
        step: '02',
        title: 'Give or RSVP in one tap',
        detail: 'Donate via Every.org or claim a volunteer shift right inside the thread.',
      },
      {
        step: '03',
        title: 'Keep a live Apple Wallet pass',
        detail: 'Your pass updates automatically with QR check-in, receipts, and schedule changes.',
      },
    ],
  },
};

export const SOLUTION_NAV_LIST: ReadonlyArray<SolutionPageSpec> = [
  SOLUTION_PAGES.nonprofits,
  SOLUTION_PAGES.funders,
  SOLUTION_PAGES.communities,
];
