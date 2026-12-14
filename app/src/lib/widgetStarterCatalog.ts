/**
 * Mind Light's starter tasks, browser mirror of STARTER_TASKS in
 * `supabase/functions/_shared/widgets/starterCatalog.ts`.
 *
 * Cross-runtime imports are forbidden, so this restates the data for
 * `widgetLayoutApi.seedStarterSet`. `widgetStarterCatalog.parity.test.ts`
 * loads the Edge module and fails unless the two are deep-equal.
 */
import {
  WIDGET_DESCRIPTOR_VERSION,
  WIDGET_FORBIDS,
  WIDGET_LARGE_TASK_UNITS,
  type TaskDescriptorV1,
  type WidgetTab,
  type WidgetTrigger,
} from './widgetDescriptorV1';

export type StarterSpecLevel = 'suggest' | 'approve' | 'auto';

export type StarterTask = {
  id: string;
  specRow: string;
  specLevel: StarterSpecLevel;
  descriptor: TaskDescriptorV1;
};

const LARGE = true;

/** Same rules as the Edge `task()`: forbid everything, Auto rows start at Approve. */
function s(
  id: string,
  specRow: string,
  specLevel: StarterSpecLevel,
  tab: WidgetTab,
  title: string,
  trigger: WidgetTrigger,
  reads: string[],
  actions: string[],
  summary: string,
  large = false,
): StarterTask {
  const descriptor: TaskDescriptorV1 = {
    version: WIDGET_DESCRIPTOR_VERSION,
    kind: 'task',
    title,
    tab,
    trigger,
    reads,
    actions,
    forbids: [...WIDGET_FORBIDS],
    defaultLevel: specLevel === 'suggest' ? 'suggest' : 'approve',
    units: large ? WIDGET_LARGE_TASK_UNITS : 1,
    summary,
  };
  return { id, specRow, specLevel, descriptor };
}

// prettier-ignore
export const STARTER_TASKS: readonly StarterTask[] = [
  s('morning-briefing', 'Home', 'auto', 'home', 'Brief the team each morning', { schedule: '0 7 * * 1-5' },
    ['donations.amount', 'financial_transactions.amount', 'nonprofit_grants.deadline'],
    ['donor-list', 'financial-transactions', 'grant-list', 'event-list'], 'A short morning note on new gifts, cash movement, grant deadlines and events.'),
  s('weekly-board-summary', 'Home', 'approve', 'home', 'Summarize the week for the board', { schedule: '0 15 * * 5' },
    ['financial_transactions.amount', 'donations.amount', 'nonprofit_programs.status'],
    ['financial-budget', 'donor-giving-trends', 'program-list', 'grant-list'], 'A one-page weekly summary for the board, drafted for an approver to send.'),
  s('restricted-funds-expiring', 'Finance', 'approve', 'financials', 'Flag restricted funds expiring', { event: 'fund.restriction_expiring' },
    ['nonprofit_funds.restriction_type', 'nonprofit_funds.expires_at', 'nonprofit_funds.balance'],
    ['financial-funds', 'team-list', 'member-task-assign'], 'Restricted funds that expire within 60 days and what is still unspent in each.'),
  s('board-packet', 'Finance', 'approve', 'financials', 'Draft the board packet', { schedule: '0 8 1 * *' },
    ['budget_line_items.planned_amount', 'financial_transactions.amount', 'nonprofit_funds.balance'],
    ['financial-budget', 'financial-funds', 'financial-transactions'], 'Budget against actual, fund balances and cash for the month, as the board packet.'),
  s('gifts-matched-to-books', 'Finance', 'auto', 'financials', 'Match gifts to the books', { event: 'gift.received' },
    ['donations.amount', 'donations.deposit_date', 'financial_transactions.reconciled_at'],
    ['donor-list', 'financial-transactions', 'team-list', 'member-task-assign'], 'Pairs each new gift with its deposit and flags any gift with no matching entry.'),
  s('thank-you-48h', 'Donors', 'approve', 'donors', 'Thank donors within 48 hours', { event: 'gift.received' },
    ['donations.received_date', 'donations.thanked_at', 'donations.donor_name'],
    ['donor-list', 'team-list', 'member-task-assign'], 'Drafts a thank-you for every gift so it can go out within 48 hours.'),
  s('lapsed-donor-calls', 'Donors', 'suggest', 'donors', 'Call lapsed donors this week', { schedule: '0 8 * * 1' },
    ['crm_contacts.last_gift_date', 'crm_contacts.total_given'],
    ['donor-list', 'donor-giving-trends'], 'A call list of donors who gave last year and not this year, with talking points.'),
  s('upgrade-candidates', 'Donors', 'suggest', 'donors', 'Find upgrade candidates', { schedule: '0 8 1 * *' },
    ['crm_contacts.total_given', 'crm_contacts.gift_count'],
    ['donor-giving-trends', 'donor-list'], 'Donors whose giving is rising, ranked, with the ask each one could take.'),
  s('next-funder-report', 'Programs', 'approve', 'programs', 'Draft the next funder report', { event: 'grant.report_due' },
    ['nonprofit_grants.reporting_requirements', 'nonprofit_programs.beneficiaries_served'],
    ['grant-list', 'program-list', 'team-list', 'member-task-assign'], 'Drafts the report due next, from the program record and the grant terms.'),
  s('attendance-gaps', 'Programs', 'approve', 'programs', 'Spot attendance gaps', { schedule: '0 8 * * 1' },
    ['nonprofit_programs.name', 'event_rsvps.status'],
    ['program-list', 'event-list-rsvps', 'team-list', 'member-task-assign'], 'Programs and sessions where attendance fell, with who to follow up with.'),
  s('grant-opportunity-scan', 'Grants', 'suggest', 'grants', 'Scan for open grants', { schedule: '0 8 * * 1' },
    ['nonprofits.mission_statement', 'nonprofit_grants.status'],
    ['grant-list', 'grant-save-to-workspace'], 'A live web lookup for open grants that fit, each with cited reasons. No catalog.'),
  s('full-grant-application', 'Grants', 'approve', 'grants', 'Draft the full grant application', { event: 'grant.deadline_approaching' },
    ['nonprofit_grants.deadline', 'nonprofit_programs.name', 'budgets.total_amount'],
    ['grant-list', 'grant-draft-proposal', 'team-list', 'member-task-assign'], 'Drafts a complete application for an approver to review section by section.', LARGE),
  s('report-deadline-tracker', 'Grants', 'auto', 'grants', 'Track grant report deadlines', { schedule: '0 7 * * 1-5' },
    ['nonprofit_grants.reporting_requirements', 'nonprofit_grants.status'],
    ['grant-list'], 'Keeps every grant report deadline in view and flags any inside 30 days.'),
  s('campaign-scheduling', 'Giving Map', 'approve', 'campaigns', 'Schedule campaign updates', { schedule: '0 8 * * 1' },
    ['campaigns.goal', 'campaigns.raised'],
    ['campaign-list', 'campaign-progress', 'campaign-create'], 'Plans the week of campaign updates from progress so far, staged for approval.'),
  s('welcome-map-donors', 'Giving Map', 'approve', 'discovery-map', 'Welcome donors from the Map', { event: 'map.donor_arrived' },
    ['donations.donor_name', 'donations.source'],
    ['donor-list', 'team-list', 'member-task-assign'], 'Drafts a welcome for each donor who first gave through the Giving Map.'),
  s('event-invite-list', 'Events', 'suggest', 'events', 'Build the invite list from top donors', { schedule: '0 8 1 * *' },
    ['crm_contacts.total_given', 'nonprofit_events.event_date'],
    ['donor-giving-trends', 'donor-list', 'event-list'], 'An invite list for the next event, drawn from top and rising donors.'),
  s('rsvp-follow-up', 'Events', 'approve', 'events', 'Follow up on RSVPs and tickets', { event: 'event.rsvp_received' },
    ['event_rsvps.status', 'nonprofit_events.event_date'],
    ['event-list', 'event-list-rsvps', 'team-list', 'member-task-assign'], 'Drafts follow-ups for guests who have not confirmed or have open tickets.'),
  s('post-event-thanks', 'Events', 'approve', 'events', 'Thank guests after each event', { event: 'event.ended' },
    ['event_rsvps.status'],
    ['event-list-rsvps', 'team-list', 'member-task-assign'], 'Drafts a thank-you to every guest who attended, staged for approval.'),
  s('new-staff-onboarding', 'Team', 'suggest', 'team', 'Onboard new staff', { event: 'team.member_joined' },
    ['nonprofit_team.role', 'nonprofit_team.joined_at'],
    ['team-list', 'team-chart', 'member-task-assign'], 'A first-week plan for each new teammate, with who they report to.'),
  s('access-review', 'Team', 'suggest', 'team', 'Review who has access', { schedule: '0 8 1 * *' },
    ['nonprofit_team.role', 'nonprofit_team.status'],
    ['team-list'], 'Every teammate with access, flagging anyone inactive or over-permissioned.'),
  s('990-prep-packet', 'Compliance', 'approve', 'verification', 'Prepare the 990 packet', { schedule: '0 8 1 2 *' },
    ['financial_transactions.amount', 'budgets.total_amount', 'nonprofit_funds.balance'],
    ['financial-budget', 'financial-transactions', 'financial-funds'], 'Gathers the year of books into the packet a preparer needs for the 990.', LARGE),
];
