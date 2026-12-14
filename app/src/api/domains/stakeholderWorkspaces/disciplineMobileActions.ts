import type { DisciplineAuthority } from './disciplineSpecs';
import type { WorkspaceStakeholderKind } from './types';

export interface DisciplineMobileActionSpec {
  readonly id: string;
  readonly title: string;
  readonly surface: 'imessage' | 'imessage_wallet';
  readonly authority: DisciplineAuthority;
  readonly promptExample: string;
  readonly tables: readonly string[];
}

export const DISCIPLINE_MOBILE_ACTIONS: Readonly<
  Record<WorkspaceStakeholderKind, readonly DisciplineMobileActionSpec[]>
> = {
  nonprofit: [
    {
      id: 'charities.mobile.check_queue',
      title: 'Sign-Off Queue Check',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'What needs approval before 5 PM between site visits?',
      tables: ['governed_actions'],
    },
    {
      id: 'charities.mobile.approve_invoice',
      title: 'Approve Staged Invoice by Text',
      surface: 'imessage',
      authority: 'approve',
      promptExample: 'Approve staged vendor bill with grant clause attribution.',
      tables: ['governed_actions', 'financial_transactions'],
    },
    {
      id: 'charities.mobile.pin_card',
      title: 'Pin Grant Draft to Home',
      surface: 'imessage',
      authority: 'approve',
      promptExample: 'Pin staged grant narrative to Home for evening review.',
      tables: ['stakeholder_card_layouts'],
    },
    {
      id: 'charities.mobile.lookup_record',
      title: 'Quick Donor or Grant Lookup',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'Who gave last fall and how much remains on grant MLF-014?',
      tables: ['donations', 'nonprofit_grants'],
    },
  ],
  board: [
    {
      id: 'board.mobile.check_runway',
      title: 'Pre-Meeting Runway Check',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'Current unrestricted cash, restricted balances, and runway?',
      tables: ['org_assertions', 'bilateral_workspace_grants'],
    },
    {
      id: 'board.mobile.check_grant_balance',
      title: 'Grant Balance Inquiry',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'How much of restricted grant MLF-014 remains?',
      tables: ['nonprofit_grants', 'governed_actions'],
    },
    {
      id: 'board.mobile.pull_990_ratio',
      title: '1-Line Form 990 Ratio Pull',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'Pull Part IX admin vs program expense ratios for board slides.',
      tables: ['org_assertions'],
    },
    {
      id: 'board.mobile.confirm_vote',
      title: 'Resolution Sign-Off Reminder',
      surface: 'imessage',
      authority: 'human_only',
      promptExample: 'Confirm pending board resolution vote.',
      tables: ['governed_actions', 'phil_governance_events'],
    },
  ],
  foundation: [
    {
      id: 'foundations.mobile.check_milestone',
      title: 'Live Grantee Milestone Check',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'How is our grantee tracking on Q3 goals before the site visit?',
      tables: ['bilateral_workspace_grants', 'org_assertions'],
    },
    {
      id: 'foundations.mobile.check_compliance',
      title: 'Disallowed-Cost and Clause Check',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'Do grantee drawdowns have any exceptions or overdue filings?',
      tables: ['governed_actions', 'org_assertions'],
    },
    {
      id: 'foundations.mobile.renewal_brief',
      title: 'Renewal Packet Summary',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'Pull a concise renewal readiness summary for docket review.',
      tables: ['bilateral_workspace_grants', 'foundation_grant_rfps'],
    },
  ],
  corporate: [
    {
      id: 'corporate.mobile.check_pool',
      title: 'Remaining Match Pool Check',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'How much of the Q4 employee matching budget is left?',
      tables: ['corporate_csr_policies'],
    },
    {
      id: 'corporate.mobile.check_roster',
      title: 'Team Shift Roster and Headcount',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'Who signed up for Saturday team volunteer shift?',
      tables: ['team_volunteer_shift_holds'],
    },
    {
      id: 'corporate.mobile.vet_org',
      title: 'Quick Charity Vetting Check',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'Does this local nonprofit pass 501(c)(3) and CA AB 488 checks?',
      tables: ['org_assertions'],
    },
  ],
  donor: [
    {
      id: 'donors.mobile.manage_shift',
      title: 'Conversational Shift Sign-Up and Reschedule',
      surface: 'imessage',
      authority: 'approve',
      promptExample: 'Confirm Saturday 8:30 AM pantry shift or move to next weekend.',
      tables: ['volunteer_hours', 'team_volunteer_shift_holds'],
    },
    {
      id: 'donors.mobile.request_receipt',
      title: 'Instant Receipt Request via iMessage',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'Send my 501(c)(3) receipt and YTD giving total.',
      tables: ['donations'],
    },
    {
      id: 'donors.mobile.wallet_pass',
      title: 'Inline Apple Wallet Supporter and Volunteer Pass',
      surface: 'imessage_wallet',
      authority: 'auto',
      promptExample: 'Open my live .pkpass Supporter and Volunteer card.',
      tables: ['wallet_pass_devices', 'volunteer_hours'],
    },
    {
      id: 'donors.mobile.qr_checkin',
      title: '1-Tap QR Shift Check-In',
      surface: 'imessage_wallet',
      authority: 'auto',
      promptExample: 'Scan Apple Wallet pass at the site kiosk to log attendance.',
      tables: ['volunteer_hours'],
    },
  ],
  beneficiary: [
    {
      id: 'beneficiaries.mobile.check_schedule',
      title: 'Pickup Time and Schedule Check',
      surface: 'imessage',
      authority: 'auto',
      promptExample: 'Check Saturday pantry pickup time and Reading Lab schedule.',
      tables: ['program_enrollments'],
    },
    {
      id: 'beneficiaries.mobile.reschedule',
      title: 'Reschedule or Request Support',
      surface: 'imessage',
      authority: 'approve',
      promptExample: 'Move Saturday pickup window or check utility assistance status.',
      tables: ['beneficiary_pass_allowances', 'governed_actions'],
    },
    {
      id: 'beneficiaries.mobile.wallet_pass',
      title: 'Inline Apple Wallet Community Benefits Pass',
      surface: 'imessage_wallet',
      authority: 'auto',
      promptExample: 'Open private .pkpass card with Bay A pickup QR code.',
      tables: ['beneficiary_pass_allowances', 'wallet_pass_devices'],
    },
    {
      id: 'beneficiaries.mobile.express_checkin',
      title: 'Dignified Express Check-In',
      surface: 'imessage_wallet',
      authority: 'auto',
      promptExample: 'Scan Apple Wallet pass at Bay A without paper forms.',
      tables: ['beneficiary_pass_allowances', 'program_enrollments'],
    },
  ],
};
