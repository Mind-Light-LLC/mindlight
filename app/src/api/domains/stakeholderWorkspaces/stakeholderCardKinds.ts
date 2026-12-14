/**
 * Catalog entry for the nonprofit (Charities) stakeholder discipline.
 * Every workspace tab packs cleanly into a 4-column V8 bento grid (`1x1 | 2x1 | 2x2 | 4x1`).
 * Zero `any`, zero em dashes.
 */
import {
  L,
  card,
  customWorkspaces,
  needsYou,
  room,
  type StakeholderCatalogEntry,
} from './stakeholderCardParts';
import { CHARITY_MORE_ROOMS } from './stakeholderCardKindsCharityMore';

export { BOARD_CATALOG_ENTRY, FOUNDATION_CATALOG_ENTRY } from './stakeholderCardKindsGovernance';

const d = (raw: string): [string, string, string, string] => {
  const [h = '', s = '', a = '', t = ''] = raw.split('|');
  return [h, s, a, t];
};

export const NONPROFIT_CATALOG_ENTRY: StakeholderCatalogEntry = {
  kind: 'nonprofit',
  label: 'Charities',
  primaryRooms: [
    room('home', 'Home', 'LayoutDashboard', 'primary', 0, [
      needsYou,
      card(
        'charity-daily-cash-pulse',
        'Operating cash and runway pulse',
        '1x1',
        'Live unrestricted bank balance and burn',
        L.finance,
        d(
          'No bank linked|Connect Plaid to see daily cash and runway.|Connect bank|settings:integrations',
        ),
        { authority: 'auto', defaultRelayTarget: 'board' },
      ),
      card(
        'charity-next-deadline',
        'Next grant and filing deadline',
        '1x1',
        'Closest funder report or statutory filing',
        L.grants,
        d(
          'No upcoming deadlines|Deadlines populate from active grants and filings.|Open grants|tab:grants',
        ),
        { authority: 'auto', defaultRelayTarget: 'board' },
      ),
      customWorkspaces,
    ]),
    room('financials', 'Finances', 'DollarSign', 'primary', 1, [
      card(
        'cash-position',
        'Cash and restricted runway',
        '1x1',
        'From live Plaid bank accounts and QuickBooks sync',
        L.finance,
        d(
          'No cash accounts yet|Connect a bank or upload a statement to see operating cash and runway.|Add an account|settings:integrations',
        ),
        {
          actionId: 'charities.finance.cash_monitor',
          authority: 'auto',
          documentTitle: 'Operating Cash and Restricted Runway Reconciliation.pdf',
          documentClause: 'Unrestricted operating cash held separate from restricted grant pools.',
          defaultRelayTarget: 'board',
        },
      ),
      card(
        'charity-burn-pace',
        'Monthly burn and close status',
        '1x1',
        'Uncategorized transactions and month-end reconciliation',
        L.finance,
        d(
          'Books clean|Uncategorized bank lines stage here for 1-tap coding.|Open finances|tab:financials',
        ),
        { authority: 'auto', defaultRelayTarget: 'board' },
      ),
      card(
        'approve-bill',
        'Bill coding and approval',
        '2x1',
        'Coded against grant clauses for ED sign-off',
        L.finance,
        d(
          'No staged vendor bills|Incoming bills are coded to restricted grant clauses and staged here.|Open finances|tab:financials',
        ),
        {
          actionId: 'charities.finance.approve_bill',
          authority: 'approve',
          documentTitle: 'Staged Vendor Bill and Grant Clause Coding Sheet.pdf',
          documentClause:
            'Flags disallowed items before ledger posting and routes for ED sign-off.',
          defaultRelayTarget: 'board',
        },
      ),
      card(
        'restricted-funds',
        'Budget variance and restricted spend-down',
        '2x2',
        'From grant awards, budgets, and terms',
        L.finance,
        d(
          'No restricted funds yet|Record an award and its spend-down pace shows up here.|Record an award|tab:grants',
        ),
        {
          actionId: 'charities.finance.budget_variance',
          authority: 'approve',
          documentTitle: 'Budget vs Actual and Restricted Spend-Down Schedule.pdf',
          documentClause: 'Alerts on expiring restricted pools and stages reclassifications.',
          defaultRelayTarget: 'board',
        },
      ),
      card(
        'charity-bank-recon',
        'Plaid to QuickBooks reconciliation',
        '2x1',
        'Matched bank clears vs general ledger vouchers',
        L.finance,
        d(
          'Not connected|Sync Plaid and QuickBooks for continuous reconciliation.|Connect accounting|settings:integrations',
        ),
        { authority: 'auto', defaultRelayTarget: 'board' },
      ),
    ]),
    room('grants', 'Grants', 'FileText', 'primary', 2, [
      card(
        'grant-search-fit',
        'Grant search and fit discovery',
        '2x1',
        'Matched to mission, geography, budget tier, and NTEE',
        L.grants,
        d(
          'No matched RFPs yet|Complete your mission and service area to match active opportunities.|Open grants|tab:grants',
        ),
        {
          actionId: 'charities.grants.search_fit',
          authority: 'auto',
          documentTitle: 'Matched Foundation and Public RFP Fit Dossier.pdf',
          documentClause: 'Evaluated against US-FED and US-CA eligibility and NTEE alignment.',
          defaultRelayTarget: 'foundation',
        },
      ),
      card(
        'grant-report-prep',
        'Grant milestone and report preparation',
        '2x1',
        'From verified ledger drawdowns and attendance counts',
        L.grants,
        d(
          'No funder reports due|Milestone reports assemble automatically from grant spend and service logs.|Open grants|tab:grants',
        ),
        {
          actionId: 'charities.grants.prepare_report',
          authority: 'approve',
          documentTitle: 'Quarterly Grantee Milestone and Drawdown Packet.pdf',
          documentClause: 'Client PII stripped; verified service counts tied to ledger vouchers.',
          defaultRelayTarget: 'foundation',
        },
      ),
      card(
        'grant-pipeline',
        'Citation-grounded grant narratives',
        '4x1',
        'Drafted from confirmed audits, budgets, and outcomes',
        L.grants,
        d(
          'No grants tracked yet|Upload a NOFO or RFP to draft with inline citations.|Add an opportunity|tab:grants',
        ),
        {
          actionId: 'charities.grants.draft_narrative',
          authority: 'approve',
          documentTitle: 'Citation-Grounded Grant Application Draft.pdf',
          documentClause: 'Every financial figure cites audited statements or confirmed books.',
          defaultRelayTarget: 'foundation',
        },
      ),
      card(
        'stakeholder-partners',
        'Partners with access',
        '2x1',
        'From workspace grants you issued',
        L.grants2way,
        d(
          'No partners connected|Invite a board member, funder, or company to a scoped room.|Invite a partner|settings:integrations',
        ),
      ),
      card(
        'charity-grant-calendar',
        'Submission and renewal calendar',
        '2x1',
        'LOI, full proposal, and quarterly report milestones',
        L.grants,
        d(
          'Calendar clear|Track upcoming NOFO deadlines and renewal windows.|Open grants|tab:grants',
        ),
        { authority: 'auto', defaultRelayTarget: 'foundation' },
      ),
    ]),
    room('donors', 'Donors', 'Heart', 'primary', 3, [
      card(
        'recent-gifts',
        'Donor search and major-gift prospects',
        '2x1',
        'From synced CRM and gift history',
        L.donors,
        d(
          'No gifts recorded yet|Import your donor history by CSV to surface repeat supporters.|Import donors|genesis:csv',
        ),
        {
          actionId: 'charities.donors.search_prospects',
          authority: 'auto',
          documentTitle: 'Stewardship and Employer-Match Prospect Cohort.pdf',
          documentClause: 'Identifies lapsed supporters and corporate 1:1 match eligibility.',
          defaultRelayTarget: 'donor',
        },
      ),
      card(
        'thank-you-receipts',
        'Personalized thank-you and 501(c)(3) receipts',
        '2x1',
        'Staged within 48 hours of each gift',
        L.donors,
        d(
          'No unthanked gifts|New gifts stage an IRS-compliant receipt and note for sign-off.|Open donors|tab:donors',
        ),
        {
          actionId: 'charities.donors.send_thank_you',
          authority: 'approve',
          documentTitle: 'IRS 501(c)(3) Donation Acknowledgment Receipt.pdf',
          documentClause: 'Checked against IRS Pub 1771 quid-pro-quo substantiation rules.',
          defaultRelayTarget: 'donor',
        },
      ),
      card(
        'charity-lybunt-recovery',
        'LYBUNT lapsed supporter cohort',
        '2x1',
        'Donors who gave last year with staged personalized check-ins',
        L.donors,
        d(
          'Zero lapsed donors|Phil identifies lapsed supporters and drafts warm follow-ups.|Open donors|tab:donors',
        ),
        { authority: 'approve', defaultRelayTarget: 'donor' },
      ),
      card(
        'charity-match-capture',
        'Unclaimed corporate 1:1 matches',
        '2x1',
        'Gifts from match-eligible employers ready for CSR claim',
        L.donors,
        d(
          'No unclaimed matches|Detects employer match eligibility on incoming donations.|Open donors|tab:donors',
        ),
        { authority: 'approve', defaultRelayTarget: 'corporate' },
      ),
    ]),
    room('programs', 'Programs', 'Layers', 'primary', 4, [
      card(
        'program-roster',
        'Program attendance and service logging',
        '2x2',
        'From pantry intake, sessions, and QR check-ins',
        L.programs,
        d(
          'No programs yet|Add the programs you run to log households served and outcomes.|Add a program|tab:programs',
        ),
        {
          actionId: 'charities.programs.log_delivery',
          authority: 'approve',
          documentTitle: 'Verified Program Service and Cold-Chain Delivery Log.pdf',
          documentClause: 'Confidential client records remain isolated under household RLS.',
          defaultRelayTarget: 'foundation',
        },
      ),
      card(
        'charity-intake-velocity',
        'Express Wallet Pass household check-ins',
        '2x1',
        'Weekly paper-free pantry and workshop QR check-ins',
        L.programs,
        d(
          'No QR check-ins yet|Issue Mind Light Passes for dignified paper-free intake.|Open programs|tab:programs',
        ),
        { authority: 'auto', defaultRelayTarget: 'beneficiary' },
      ),
      card(
        'charity-cold-chain-checks',
        'Cold-storage and site safety logs',
        '2x1',
        'Daily temperature, inventory, and food-safety attestations',
        L.programs,
        d(
          'No safety logs today|Site coordinators log cooler temps by iMessage or web.|Open programs|tab:programs',
        ),
        { authority: 'approve', defaultRelayTarget: 'board' },
      ),
    ]),
  ],
  moreRooms: CHARITY_MORE_ROOMS,
};
