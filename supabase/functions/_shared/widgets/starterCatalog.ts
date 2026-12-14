/**
 * Mind Light's starter tasks as widget descriptors: the "Where each tab's work
 * goes" table in docs/product/task-rail/spec.md, one entry per starter task
 * the governed action registry can already carry. Data, not code: a later
 * cell seeds task_templates from this list. Every entry must pass
 * parseWidgetDescriptorV1 (tests/widget-starter-catalog.test.ts).
 *
 * `specLevel` keeps the level the spec table names. A descriptor's
 * defaultLevel is suggest or approve only, so an Auto row starts at approve
 * and the org raises it. `UNEXPRESSED_STARTER_TASKS` names the rows no
 * governed action can carry yet, so a gap is a line here, not a silent drop.
 *
 * Each row sits on its OWN workspace tab (decided 2026-10-08), not the tab the
 * spec table's "Lives in" column folded it into: Grants on grants, Giving Map
 * on discovery-map, Events on events, Team on team, Compliance on
 * verification. Campaign updates sit on campaigns, the tab they act on.
 *
 * `reads` paths are columns present in src/types/supabase.ts on 2026-10-08.
 *
 * `actions` holds two kinds of name. Read handlers (donor-list, grant-list and
 * the rest) scope what the run looks at; a headless run at Approve is offered
 * ONLY the names that are also in PHIL_ACTION_CAPABILITY_NAMES, so a row with
 * none of those stages nothing. Rows whose job ends in work a person owns
 * declare `member-task-assign` (internal, executes on approval, no stakes
 * class) with `team-list`, the read that supplies the assignee profile id.
 * Briefings, packets and lists stay read-only: their run output IS the draft.
 * tests/widget-starter-catalog.test.ts pins both sets.
 */
import type { TaskDescriptorV1, WidgetTab, WidgetTrigger } from './descriptorV1.ts';
import { WIDGET_DESCRIPTOR_VERSION, WIDGET_LARGE_TASK_UNITS } from './descriptorV1.ts';

export type StarterSpecLevel = 'suggest' | 'approve' | 'auto';

export type StarterTask = {
  /** Stable id, the future task_templates slug. */
  id: string;
  /** The spec table row ("Today's tab") this came from. */
  specRow: string;
  specLevel: StarterSpecLevel;
  descriptor: TaskDescriptorV1;
};

type Spec = Omit<StarterTask, 'descriptor'> & {
  title: string;
  tab: WidgetTab;
  trigger: WidgetTrigger;
  reads: string[];
  actions: string[];
  summary: string;
  large?: boolean;
};

/** Nothing leaves the building, no money moves, nothing is deleted. */
function task(spec: Spec): StarterTask {
  return {
    id: spec.id,
    specRow: spec.specRow,
    specLevel: spec.specLevel,
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'task',
      title: spec.title,
      tab: spec.tab,
      trigger: spec.trigger,
      reads: spec.reads,
      actions: spec.actions,
      forbids: [
        'send_email',
        'send_sms',
        'post_publicly',
        'move_money',
        'delete_records',
        'read_confidential_notes',
      ],
      defaultLevel: spec.specLevel === 'suggest' ? 'suggest' : 'approve',
      units: spec.large ? WIDGET_LARGE_TASK_UNITS : 1,
      summary: spec.summary,
    },
  };
}

const WEEKDAY_MORNING = { schedule: '0 7 * * 1-5' };
const FRIDAY_AFTERNOON = { schedule: '0 15 * * 5' };
const MONDAY_MORNING = { schedule: '0 8 * * 1' };
const MONTH_START = { schedule: '0 8 1 * *' };

export const STARTER_TASKS: readonly StarterTask[] = [
  // Home
  task({
    id: 'morning-briefing',
    specRow: 'Home',
    specLevel: 'auto',
    title: 'Brief the team each morning',
    tab: 'home',
    trigger: WEEKDAY_MORNING,
    reads: ['donations.amount', 'financial_transactions.amount', 'nonprofit_grants.deadline'],
    actions: ['donor-list', 'financial-transactions', 'grant-list', 'event-list'],
    summary: 'A short morning note on new gifts, cash movement, grant deadlines and events.',
  }),
  task({
    id: 'weekly-board-summary',
    specRow: 'Home',
    specLevel: 'approve',
    title: 'Summarize the week for the board',
    tab: 'home',
    trigger: FRIDAY_AFTERNOON,
    reads: ['financial_transactions.amount', 'donations.amount', 'nonprofit_programs.status'],
    actions: ['financial-budget', 'donor-giving-trends', 'program-list', 'grant-list'],
    summary: 'A one-page weekly summary for the board, drafted for an approver to send.',
  }),
  // Finance
  task({
    id: 'restricted-funds-expiring',
    specRow: 'Finance',
    specLevel: 'approve',
    title: 'Flag restricted funds expiring',
    tab: 'financials',
    trigger: { event: 'fund.restriction_expiring' },
    reads: [
      'nonprofit_funds.restriction_type',
      'nonprofit_funds.expires_at',
      'nonprofit_funds.balance',
    ],
    actions: ['financial-funds', 'team-list', 'member-task-assign'],
    summary: 'Restricted funds that expire within 60 days and what is still unspent in each.',
  }),
  task({
    id: 'board-packet',
    specRow: 'Finance',
    specLevel: 'approve',
    title: 'Draft the board packet',
    tab: 'financials',
    trigger: MONTH_START,
    reads: [
      'budget_line_items.planned_amount',
      'financial_transactions.amount',
      'nonprofit_funds.balance',
    ],
    actions: ['financial-budget', 'financial-funds', 'financial-transactions'],
    summary: 'Budget against actual, fund balances and cash for the month, as the board packet.',
  }),
  task({
    id: 'gifts-matched-to-books',
    specRow: 'Finance',
    specLevel: 'auto',
    title: 'Match gifts to the books',
    tab: 'financials',
    trigger: { event: 'gift.received' },
    reads: ['donations.amount', 'donations.deposit_date', 'financial_transactions.reconciled_at'],
    actions: ['donor-list', 'financial-transactions', 'team-list', 'member-task-assign'],
    summary: 'Pairs each new gift with its deposit and flags any gift with no matching entry.',
  }),
  // Donors
  task({
    id: 'thank-you-48h',
    specRow: 'Donors',
    specLevel: 'approve',
    title: 'Thank donors within 48 hours',
    tab: 'donors',
    trigger: { event: 'gift.received' },
    reads: ['donations.received_date', 'donations.thanked_at', 'donations.donor_name'],
    actions: ['donor-list', 'team-list', 'member-task-assign'],
    summary: 'Drafts a thank-you for every gift so it can go out within 48 hours.',
  }),
  task({
    id: 'lapsed-donor-calls',
    specRow: 'Donors',
    specLevel: 'suggest',
    title: 'Call lapsed donors this week',
    tab: 'donors',
    trigger: MONDAY_MORNING,
    reads: ['crm_contacts.last_gift_date', 'crm_contacts.total_given'],
    actions: ['donor-list', 'donor-giving-trends'],
    summary: 'A call list of donors who gave last year and not this year, with talking points.',
  }),
  task({
    id: 'upgrade-candidates',
    specRow: 'Donors',
    specLevel: 'suggest',
    title: 'Find upgrade candidates',
    tab: 'donors',
    trigger: MONTH_START,
    reads: ['crm_contacts.total_given', 'crm_contacts.gift_count'],
    actions: ['donor-giving-trends', 'donor-list'],
    summary: 'Donors whose giving is rising, ranked, with the ask each one could take.',
  }),
  // Programs
  task({
    id: 'next-funder-report',
    specRow: 'Programs',
    specLevel: 'approve',
    title: 'Draft the next funder report',
    tab: 'programs',
    trigger: { event: 'grant.report_due' },
    reads: ['nonprofit_grants.reporting_requirements', 'nonprofit_programs.beneficiaries_served'],
    actions: ['grant-list', 'program-list', 'team-list', 'member-task-assign'],
    summary: 'Drafts the report due next, from the program record and the grant terms.',
  }),
  task({
    id: 'attendance-gaps',
    specRow: 'Programs',
    specLevel: 'approve',
    title: 'Spot attendance gaps',
    tab: 'programs',
    trigger: MONDAY_MORNING,
    reads: ['nonprofit_programs.name', 'event_rsvps.status'],
    actions: ['program-list', 'event-list-rsvps', 'team-list', 'member-task-assign'],
    summary: 'Programs and sessions where attendance fell, with who to follow up with.',
  }),
  // Grants
  task({
    id: 'grant-opportunity-scan',
    specRow: 'Grants',
    specLevel: 'suggest',
    title: 'Scan for open grants',
    tab: 'grants',
    trigger: MONDAY_MORNING,
    reads: ['nonprofits.mission_statement', 'nonprofit_grants.status'],
    actions: ['grant-list', 'grant-save-to-workspace'],
    summary: 'A live web lookup for open grants that fit, each with cited reasons. No catalog.',
  }),
  task({
    id: 'full-grant-application',
    specRow: 'Grants',
    specLevel: 'approve',
    title: 'Draft the full grant application',
    tab: 'grants',
    trigger: { event: 'grant.deadline_approaching' },
    reads: ['nonprofit_grants.deadline', 'nonprofit_programs.name', 'budgets.total_amount'],
    actions: ['grant-list', 'grant-draft-proposal', 'team-list', 'member-task-assign'],
    summary: 'Drafts a complete application for an approver to review section by section.',
    large: true,
  }),
  task({
    id: 'report-deadline-tracker',
    specRow: 'Grants',
    specLevel: 'auto',
    title: 'Track grant report deadlines',
    tab: 'grants',
    trigger: WEEKDAY_MORNING,
    reads: ['nonprofit_grants.reporting_requirements', 'nonprofit_grants.status'],
    actions: ['grant-list'],
    summary: 'Keeps every grant report deadline in view and flags any inside 30 days.',
  }),
  // Giving Map
  task({
    id: 'campaign-scheduling',
    specRow: 'Giving Map',
    specLevel: 'approve',
    title: 'Schedule campaign updates',
    tab: 'campaigns',
    trigger: MONDAY_MORNING,
    reads: ['campaigns.goal', 'campaigns.raised'],
    actions: ['campaign-list', 'campaign-progress', 'campaign-create'],
    summary: 'Plans the week of campaign updates from progress so far, staged for approval.',
  }),
  task({
    id: 'welcome-map-donors',
    specRow: 'Giving Map',
    specLevel: 'approve',
    title: 'Welcome donors from the Map',
    tab: 'discovery-map',
    trigger: { event: 'map.donor_arrived' },
    reads: ['donations.donor_name', 'donations.source'],
    actions: ['donor-list', 'team-list', 'member-task-assign'],
    summary: 'Drafts a welcome for each donor who first gave through the Giving Map.',
  }),
  // Events
  task({
    id: 'event-invite-list',
    specRow: 'Events',
    specLevel: 'suggest',
    title: 'Build the invite list from top donors',
    tab: 'events',
    trigger: MONTH_START,
    reads: ['crm_contacts.total_given', 'nonprofit_events.event_date'],
    actions: ['donor-giving-trends', 'donor-list', 'event-list'],
    summary: 'An invite list for the next event, drawn from top and rising donors.',
  }),
  task({
    id: 'rsvp-follow-up',
    specRow: 'Events',
    specLevel: 'approve',
    title: 'Follow up on RSVPs and tickets',
    tab: 'events',
    trigger: { event: 'event.rsvp_received' },
    reads: ['event_rsvps.status', 'nonprofit_events.event_date'],
    actions: ['event-list', 'event-list-rsvps', 'team-list', 'member-task-assign'],
    summary: 'Drafts follow-ups for guests who have not confirmed or have open tickets.',
  }),
  task({
    id: 'post-event-thanks',
    specRow: 'Events',
    specLevel: 'approve',
    title: 'Thank guests after each event',
    tab: 'events',
    trigger: { event: 'event.ended' },
    reads: ['event_rsvps.status'],
    actions: ['event-list-rsvps', 'team-list', 'member-task-assign'],
    summary: 'Drafts a thank-you to every guest who attended, staged for approval.',
  }),
  // Team
  task({
    id: 'new-staff-onboarding',
    specRow: 'Team',
    specLevel: 'suggest',
    title: 'Onboard new staff',
    tab: 'team',
    trigger: { event: 'team.member_joined' },
    reads: ['nonprofit_team.role', 'nonprofit_team.joined_at'],
    actions: ['team-list', 'team-chart', 'member-task-assign'],
    summary: 'A first-week plan for each new teammate, with who they report to.',
  }),
  task({
    id: 'access-review',
    specRow: 'Team',
    specLevel: 'suggest',
    title: 'Review who has access',
    tab: 'team',
    trigger: MONTH_START,
    reads: ['nonprofit_team.role', 'nonprofit_team.status'],
    actions: ['team-list'],
    summary: 'Every teammate with access, flagging anyone inactive or over-permissioned.',
  }),
  // Compliance
  task({
    id: '990-prep-packet',
    specRow: 'Compliance',
    specLevel: 'approve',
    title: 'Prepare the 990 packet',
    tab: 'verification',
    trigger: { schedule: '0 8 1 2 *' },
    reads: ['financial_transactions.amount', 'budgets.total_amount', 'nonprofit_funds.balance'],
    actions: ['financial-budget', 'financial-transactions', 'financial-funds'],
    summary: 'Gathers the year of books into the packet a preparer needs for the 990.',
    large: true,
  }),
];

/** Spec rows no governed action can carry yet, and what is missing. */
export const UNEXPRESSED_STARTER_TASKS: readonly {
  specRow: string;
  task: string;
  missing: string;
}[] = [
  { specRow: 'Home', task: 'Approvals queue', missing: 'no governed action reads phil_work_items' },
  {
    specRow: 'Programs',
    task: 'Outcomes from intake forms',
    missing: 'no governed action reads intake form responses',
  },
  {
    specRow: 'Giving Map',
    task: 'Keep your profile current',
    missing: 'no governed action reads or edits the Map profile',
  },
  {
    specRow: 'Team',
    task: 'Volunteer shift reminders',
    missing: 'no governed action lists shifts or sends a reminder',
  },
  {
    specRow: 'Compliance',
    task: 'State registration renewals',
    missing: 'no governed action reads registrations',
  },
  {
    specRow: 'Compliance',
    task: 'Board policy evidence',
    missing: 'no governed action reads board policies',
  },
];

export {
  SAFETY_NET_STARTER_TASKS,
  SAFETY_NET_STARTER_TOOLS,
  SAFETY_NET_STARTER_VIEWS,
  SAFETY_NET_STARTER_WIDGETS,
  type SafetyNetStarterEntry,
} from './safetyNetStarterCatalog.ts';
