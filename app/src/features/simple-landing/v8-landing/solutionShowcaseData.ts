import type { SolutionSlug } from './solutionLandingPageData';
import { COMMUNITIES_SHOWCASE_ITEMS } from './solutionShowcaseCommunitiesData';

export interface SolutionWorkflowTab {
  id: string;
  title: string;
  journeyLabel?: string;
  summary: string;
  workspaceTag: string;
  accent: string;
  accentBg: string;
  docTitle: string;
  docBadge: string;
  docExcerptTitle: string;
  docExcerptBody: string;
  philHeading: string;
  philAssessment: string;
  statusLabel: string;
  sources: readonly string[];
  actionLabel: string;
}

export const SOLUTION_SHOWCASE_HEADINGS: Record<SolutionSlug, string> = {
  nonprofits: 'How Nonprofit Teams Stay Ahead',
  funders: 'How Foundations & CSR Teams Care for Communities',
  communities: 'Care for your community. Get help from your community.',
};

export const SOLUTION_WORKFLOW_TABS: Record<SolutionSlug, readonly SolutionWorkflowTab[]> = {
  nonprofits: [
    {
      id: 'grant-review',
      title: 'Grant Writing & Citations',
      summary:
        'Delegate first-pass grant narratives and budget justifications to Phil in minutes, with every outcome figure cited directly to your Form 990 and program logs.',
      workspaceTag: 'Grants',
      accent: '#6d28d9',
      accentBg: '#f5f1ff',
      docTitle: 'CA_Youth_Family_Grant_Draft.pdf',
      docBadge: '19 citations',
      docExcerptTitle: 'SECTION IV · PROGRAM OUTCOMES',
      docExcerptBody:
        'Oak Street served 142 households weekly through the Saturday Pantry and 312 youth in the Reading Lab, maintaining an 11.2% administrative ratio below the 12% award cap.',
      philHeading: "Phil's first-pass review",
      philAssessment:
        'All 19 figures match FY2025 Form 990 Part IX and QuickBooks Class 02. Ready for Executive Director sign-off before portal submission.',
      statusLabel: 'Verified · 11.2% admin',
      sources: ['FY2025_Form_990.pdf', 'Award_MLF_014.pdf'],
      actionLabel: 'Stage for ED approval',
    },
    {
      id: 'restricted-funds',
      title: 'Restricted Fund Protection',
      summary:
        'Keep restricted grant dollars separated from general operating cash automatically with read-only Plaid and QuickBooks class tie-outs.',
      workspaceTag: 'Finances',
      accent: '#15803d',
      accentBg: '#eef8f1',
      docTitle: 'QuickBooks_Class_02_Ledger',
      docBadge: 'Live bank sync',
      docExcerptTitle: 'RESTRICTED CLASS 02 · MEALS PROGRAM',
      docExcerptBody:
        'Operating cash: $218,400 (14.2 mo runway). Restricted Food Pantry balance: $106,600 tied across 19 matched vendor invoices with 0 disallowed charges.',
      philHeading: "Phil's ledger check",
      philAssessment:
        'Invoice #INV-304 ($18,400 Valley Food Bank) matches Award MLF-014 Clause 3. Paused for Treasurer sign-off before ACH release.',
      statusLabel: '0 disallowed costs',
      sources: ['Checking ··4419', 'QB Class 02'],
      actionLabel: 'Review ACH gate',
    },
    {
      id: 'donor-stewardship',
      title: 'Donor Thank-Yous & Receipts',
      summary:
        'Draft personalized 48-hour thank-you notes and instant IRS 501(c)(3) receipts the moment a gift lands, while keeping donor restrictions tagged.',
      workspaceTag: 'Donors',
      accent: '#be185d',
      accentBg: '#fdf2f7',
      docTitle: 'Year_End_Appeal_Receipts',
      docBadge: '38 gifts today',
      docExcerptTitle: 'PERSONALIZED STEWARDSHIP DRAFT',
      docExcerptBody:
        'Dear Maya, thank you for your $150 gift to the Autumn Supper & Youth Reading Lab. Your consolidated 501(c)(3) receipt is attached and synced to your Wallet.',
      philHeading: "Phil's donor check",
      philAssessment:
        '38 year-end gifts deduplicated across Givebutter and Stripe. 0 duplicate households detected; ready for Development Director review.',
      statusLabel: '38 receipts staged',
      sources: ['Givebutter sync', 'Zeffy settlement'],
      actionLabel: 'Approve & send batch',
    },
    {
      id: 'board-packets',
      title: 'Board & Form 990 Packets',
      summary:
        'Assemble board-ready financial packets, cash runway forecasts, and Form 990 supporting schedules without chasing spreadsheets.',
      workspaceTag: 'Board',
      accent: '#0f766e',
      accentBg: '#eef8f7',
      docTitle: 'Q4_Board_Finance_Packet.pdf',
      docBadge: 'Board ready',
      docExcerptTitle: 'EXECUTIVE SUMMARY · Q4 FIDUCIARY',
      docExcerptBody:
        'Program ratio stands at 88.8% with 14.2 months of operating reserve. Two upcoming grant renewals are staged for trustee review this Thursday.',
      philHeading: "Phil's packet audit",
      philAssessment:
        'Every chart links back to live bank balances and signed receipts. Read-only trustee access verified with zero client PII exposed.',
      statusLabel: '7 trustees synced',
      sources: ['Board minutes', 'Plaid runway'],
      actionLabel: 'Publish to Board Room',
    },
    {
      id: 'events-wallet',
      title: 'Events, Shifts & Wallet Passes',
      summary:
        'Launch community suppers and volunteer shifts with 1-tap Apple Wallet passes and 2-way iMessage check-ins that log hours automatically.',
      workspaceTag: 'Events',
      accent: '#c2410c',
      accentBg: '#fff5ed',
      docTitle: 'Saturday_Pantry_Roster',
      docBadge: '85 passes live',
      docExcerptTitle: 'SHIFT & PASS COORDINATION',
      docExcerptBody:
        '85 Autumn Supper and Saturday Pantry passes issued to Apple Wallet. 142 household check-ins verified via rotating QR codes with zero PII stored on passes.',
      philHeading: "Phil's shift check",
      philAssessment:
        '2 volunteer spots opened on the senior delivery route. Drafted an iMessage alert to verified drivers ready for Operations approval.',
      statusLabel: '142 households logged',
      sources: ['Apple Wallet .pkpass', 'iMessage RSVPs'],
      actionLabel: 'Send shift update',
    },
  ],

  funders: [
    {
      id: 'rfp-review',
      title: 'RFP & LOI Review',
      summary:
        'Score incoming letters of intent against your charter criteria in minutes with inline citations to each nonprofit’s verified financials.',
      workspaceTag: 'Grantmaking',
      accent: '#6d28d9',
      accentBg: '#f5f1ff',
      docTitle: 'Q4_RFP_Docket_Review',
      docBadge: '22 LOIs scored',
      docExcerptTitle: 'CHARTER ALIGNMENT · OAK STREET',
      docExcerptBody:
        'Alameda County food security focus (100% match). FY2025 Form 990 shows 88.8% program spend and clean audit history across 3 prior awards.',
      philHeading: "Phil's charter review",
      philAssessment:
        'Meets all 4 committee thresholds. Flagged 1 clarifying question on cold-storage capital equipment for your program officer call.',
      statusLabel: '96% charter fit',
      sources: ['IRS Pub 78', 'Grantee Form 990'],
      actionLabel: 'Advance to docket',
    },
    {
      id: 'standing-checks',
      title: 'Live 501(c)(3) Standing',
      summary:
        'Verify IRS tax-exempt status, CA AB 488 charity registry standing, and Form 990 currency continuously before every disbursement.',
      workspaceTag: 'Compliance',
      accent: '#15803d',
      accentBg: '#eef8f1',
      docTitle: 'Registry_Standing_Audit',
      docBadge: '14 grantees checked',
      docExcerptTitle: 'LIVE REGULATORY VERIFICATION',
      docExcerptBody:
        'EIN 94-3819204 (Oak Street Community Center): IRS 501(c)(3) Public Charity Active · California Attorney General RRF-1 Current · 0 delinquent filings.',
      philHeading: "Phil's standing check",
      philAssessment:
        'All 14 active portfolio grantees verified in good standing today. Automated pre-wire gate armed for Q4 tranche releases.',
      statusLabel: '0 compliance flags',
      sources: ['IRS EO BMF', 'CA DOJ Registry'],
      actionLabel: 'Approve tranche gate',
    },
    {
      id: 'milestone-proof',
      title: 'Grantee Milestone Proof',
      summary:
        'Replace static PDF progress reports with live, consented grantee metrics tied straight to verified attendance and restricted spend.',
      workspaceTag: 'Outcomes',
      accent: '#2563eb',
      accentBg: '#eff6ff',
      docTitle: 'Q3_Milestone_Verification',
      docBadge: '95% target met',
      docExcerptTitle: 'CONSENTED GRANTEE OUTCOMES',
      docExcerptBody:
        '142 households served weekly against 150-household Q3 milestone (95%). $106,600 direct meals spend verified with 0 disallowed charges.',
      philHeading: "Phil's outcome audit",
      philAssessment:
        'Grantee Executive Director signed off on Q3 numbers Dec 10 at 9:14 AM (Receipt #4812). Zero follow-up emails required.',
      statusLabel: 'Receipt #4812 cited',
      sources: ['Grantee room', 'QB Class 02 proof'],
      actionLabel: 'Release Q4 tranche',
    },
    {
      id: 'tranche-payouts',
      title: 'Tranche Approvals & Payouts',
      summary:
        'Stage grant disbursements with dual-sign-off controls, committee dockets, and automatic audit receipts for board governance.',
      workspaceTag: 'Disbursements',
      accent: '#b45309',
      accentBg: '#fef6e7',
      docTitle: 'Tranche_Release_MLF_014',
      docBadge: '$70,000 staged',
      docExcerptTitle: 'COMMITTEE PAYOUT AUTHORIZATION',
      docExcerptBody:
        'Second tranche of $70,000 to Oak Street Community Center. Standing verified, Q3 milestone met, and Sage Intacct payout entry prepared.',
      philHeading: "Phil's payout check",
      philAssessment:
        'Paused for Program Director and Finance Officer dual sign-off. Complete audit lineage saved automatically on release.',
      statusLabel: 'Awaiting sign-off',
      sources: ['Award MLF-014', 'Sage Intacct'],
      actionLabel: 'Sign off tranche',
    },
    {
      id: 'corporate-matching',
      title: 'Corporate Employee Matching',
      summary:
        'Run 1:1 employee gift matching and team VTO volunteer shifts with 0% platform cut and instant audit-ready ESG packets.',
      workspaceTag: 'Corporate CSR',
      accent: '#be185d',
      accentBg: '#fdf2f7',
      docTitle: 'Q4_Employee_Match_Pool',
      docBadge: '0% match fee',
      docExcerptTitle: 'COMPANY-WIDE GIVING SUMMARY',
      docExcerptBody:
        '$65,500 matched YTD across 18 vetted local charities. 100% of every gift and match reaches the nonprofit with consolidated employee receipts.',
      philHeading: "Phil's CSR tie-out",
      philAssessment:
        '15 employee VTO pantry spots confirmed for Saturday with digital waivers signed. ESG board summary updated automatically.',
      statusLabel: '100% vetted',
      sources: ['Payroll sync', 'Every.org receipts'],
      actionLabel: 'Export ESG packet',
    },
  ],

  communities: COMMUNITIES_SHOWCASE_ITEMS,
};
