/**
 * Blueprint text and Phil prompt builders for editable Side Portal documents
 * across Finance, Donor, Campaign, and General Management. No em dashes.
 */
import type { SidePortalLiveDraftPayload } from './sidePortalTypes';
import type { OutboundDocKind } from './outboundDocTemplates';

export interface OutboundDocBlueprint {
  title: string;
  subject: string;
  body: string;
  prompt: string;
  domainLabel: string;
  accentHex: string;
  eyebrowLabel: string;
  bodyLabel: string;
  artifactKind: string;
  draftKind: SidePortalLiveDraftPayload['kind'];
}

export function resolveOutboundDocBlueprint(
  kind: OutboundDocKind,
  safeOrg: string,
): OutboundDocBlueprint {
  const today = new Date().toISOString().slice(0, 10);
  switch (kind) {
    case 'donor_email':
      return {
        title: 'Donor Email',
        subject: `Thank you from ${safeOrg}`,
        body: [
          `Hi [Donor Name],`,
          '',
          `Thank you for standing with ${safeOrg}. Your support directly powers our local programs and keeps services running for our community.`,
          '',
          `Warmly,`,
          `${safeOrg} Team`,
        ].join('\n'),
        prompt: `Draft a warm, personal 1:1 donor thank-you email from ${safeOrg} grounded in verified gift and program records.`,
        domainLabel: 'Outreach',
        accentHex: '#db2777',
        eyebrowLabel: 'Donor Email',
        bodyLabel: 'Email message',
        artifactKind: 'donor_email',
        draftKind: 'stewardship_note',
      };
    case 'mass_email':
      return {
        title: 'Mass Email & Newsletter',
        subject: `${safeOrg} Community Update`,
        body: [
          `Friends of ${safeOrg},`,
          '',
          'Highlights from this month:',
          '- Program milestones and households served',
          '- Upcoming community events and volunteer shifts',
          '',
          'How you can help next:',
          '- Share this update or join us at our next event.',
        ].join('\n'),
        prompt: `Draft a concise, warm community newsletter and mass email for ${safeOrg} grounded in recent verified program outcomes and upcoming events.`,
        domainLabel: 'Newsletter',
        accentHex: '#db2777',
        eyebrowLabel: 'Mass Email & Newsletter',
        bodyLabel: 'Newsletter body',
        artifactKind: 'newsletter',
        draftKind: 'segment_mailer',
      };
    case 'sign_in_sheet':
      return {
        title: 'Sign-In Sheet',
        subject: `${safeOrg} Event & Volunteer Sign-In Sheet`,
        body: [
          `${safeOrg} Sign-In Sheet`,
          `Date: ${today}   |   Location: ________________________`,
          '',
          'Columns: Name | Role (Volunteer / Guest / Staff) | Email or Phone | Time In | Time Out | Initials',
          '- 1. ________________________________________________________',
          '- 2. ________________________________________________________',
          '- 3. ________________________________________________________',
          '- 4. ________________________________________________________',
          '- 5. ________________________________________________________',
        ].join('\n'),
        prompt: `Create a clean printable sign-in sheet for ${safeOrg} for our upcoming event or volunteer shift, including check-in columns and safety notes.`,
        domainLabel: 'Sign-In Sheet',
        accentHex: '#0d9488',
        eyebrowLabel: 'Sign-In Sheet',
        bodyLabel: 'Sign-in sheet content',
        artifactKind: 'sign_in_sheet',
        draftKind: 'donor_brief',
      };
    case 'report':
      return {
        title: 'Board Financial Package',
        subject: `${safeOrg} Board Financial Package`,
        body: [
          `${safeOrg} Board Financial Package`,
          `Prepared ${today}`,
          '',
          'Cash & Liquidity:',
          '- Unrestricted cash balance and months of operating runway',
          '- Restricted grant balances and spend-down status',
          '',
          'Budget vs. Actual Highlights:',
          '- Year-to-date revenue, expense, and key variances',
          '',
          'Board Decisions Needed:',
          '- Review reserve transfer and Q1 program allocations.',
        ].join('\n'),
        prompt: `Draft a grounded Board Financial Package for ${safeOrg} using verified cash, budget vs actual, and restricted fund records. Cite every figure clearly.`,
        domainLabel: 'Finance',
        accentHex: '#15803d',
        eyebrowLabel: 'Board Financial Package',
        bodyLabel: 'Report content',
        artifactKind: 'board_report',
        draftKind: 'donor_brief',
      };
    case 'budget_vs_actual':
      return {
        title: 'Budget vs. Actual',
        subject: `${safeOrg} Budget vs. Actual Report`,
        body: [
          `${safeOrg} Budget vs. Actual`,
          `Period ending ${today}`,
          '',
          'Revenue Performance:',
          '- Grants, individual giving, and campaign income vs budget',
          '',
          'Program & Operating Spend:',
          '- Actual expenses vs approved budget by program',
          '',
          'Notes & Variance Explanations:',
          '- Highlight timing shifts and grant spend-down pacing.',
        ].join('\n'),
        prompt: `Draft a Budget vs Actual variance report for ${safeOrg} grounded in recorded transactions and program budgets. Cite every number.`,
        domainLabel: 'Finance',
        accentHex: '#15803d',
        eyebrowLabel: 'Budget vs. Actual',
        bodyLabel: 'Budget variance report',
        artifactKind: 'budget_vs_actual',
        draftKind: 'donor_brief',
      };
    case 'tax_990':
      return {
        title: 'Tax & 990 Workpapers',
        subject: `${safeOrg} Tax & Form 990 Summary`,
        body: [
          `${safeOrg} Tax & Form 990 Workpaper Summary`,
          `Prepared ${today}`,
          '',
          'Filing Readiness:',
          '- IRS Form 990 and California RRF-1 checklist status',
          '- Revenue breakdown: grants, contributions, program service revenue',
          '',
          'CPA Follow-Up Items:',
          '- Confirm restricted net asset roll-forward and officer disclosures.',
        ].join('\n'),
        prompt: `Draft a Form 990 and CA RRF-1 workpaper summary for ${safeOrg} from verified revenue, expense, and grant records.`,
        domainLabel: 'Finance',
        accentHex: '#15803d',
        eyebrowLabel: 'Tax & 990 Workpapers',
        bodyLabel: 'Tax summary',
        artifactKind: 'tax_summary',
        draftKind: 'donor_brief',
      };
    case 'giving_details':
      return {
        title: 'Year-End Giving Statements',
        subject: `Thank you for supporting ${safeOrg}`,
        body: [
          `Support ${safeOrg}`,
          '',
          'What your gift makes possible:',
          '- Plain-English impact summary grounded in verified program outcomes',
          '',
          'Tax Receipt & Giving Details:',
          '- No goods or services were provided in exchange for these contributions.',
          '- Online giving link: https://mindlight.studio/give/...',
        ].join('\n'),
        prompt: `Draft a warm, IRS-compliant year-end giving statement cover letter and giving summary for ${safeOrg} grounded in verified donor and program records.`,
        domainLabel: 'Donor',
        accentHex: '#db2777',
        eyebrowLabel: 'Year-End Giving Statements',
        bodyLabel: 'Giving statement',
        artifactKind: 'giving_details',
        draftKind: 'stewardship_note',
      };
    case 'donor_retention':
      return {
        title: 'Retention & Lapsed Brief',
        subject: `${safeOrg} Donor Retention & Lapsed Brief`,
        body: [
          `${safeOrg} Donor Retention & Lapsed Brief`,
          `Prepared ${today}`,
          '',
          'Retention Snapshot:',
          '- Year-over-year donor retention rate and active recurring sustainers',
          '',
          'Lapsed (LYBUNT) Priority Follow-Ups:',
          '- Households who gave last year and have not yet renewed this year',
        ].join('\n'),
        prompt: `Draft a donor retention and lapsed (LYBUNT) brief for ${safeOrg} grounded in verified gift history, with specific reactivation next steps.`,
        domainLabel: 'Donor',
        accentHex: '#db2777',
        eyebrowLabel: 'Donor Retention Brief',
        bodyLabel: 'Retention brief',
        artifactKind: 'donor_retention',
        draftKind: 'donor_brief',
      };
    case 'campaign_roi':
      return {
        title: 'Campaign ROI & Gift Pyramid',
        subject: `${safeOrg} Campaign Performance & ROI Report`,
        body: [
          `${safeOrg} Campaign Performance & ROI`,
          `As of ${today}`,
          '',
          'Goal Pacing & Gift Pyramid:',
          '- Total raised vs goal, gift count, average and median gift',
          '- Lead, major, and community gift tier breakdown',
          '',
          'Channel Performance & Closing Push:',
          '- Top-performing channels and remaining outreach priorities.',
        ].join('\n'),
        prompt: `Draft a Campaign ROI and Gift Pyramid report for ${safeOrg} from verified campaign gifts and goals.`,
        domainLabel: 'Campaign',
        accentHex: '#7c3aed',
        eyebrowLabel: 'Campaign ROI Report',
        bodyLabel: 'Campaign report',
        artifactKind: 'campaign_roi',
        draftKind: 'donor_brief',
      };
    case 'campaign_pledges':
      return {
        title: 'Quiet-Phase & Pledge Pipeline',
        subject: `${safeOrg} Pledge Pipeline Report`,
        body: [
          `${safeOrg} Quiet-Phase & Pledge Pipeline`,
          `As of ${today}`,
          '',
          'Committed vs. Collected:',
          '- Total pledges committed, collected to date, and outstanding balance',
          '',
          'Next Follow-Ups:',
          '- Open lead pledges and scheduled collection dates.',
        ].join('\n'),
        prompt: `Draft a Quiet-Phase and Pledge Pipeline report for ${safeOrg} using recorded campaign pledges and collections.`,
        domainLabel: 'Campaign',
        accentHex: '#7c3aed',
        eyebrowLabel: 'Pledge Pipeline',
        bodyLabel: 'Pledge report',
        artifactKind: 'campaign_pledges',
        draftKind: 'donor_brief',
      };
    case 'program_sheet':
      return {
        title: 'Program Sheet',
        subject: `${safeOrg} Program Sheet`,
        body: [
          `${safeOrg} Program Sheet`,
          '',
          'Program Summary:',
          '- Core services delivered, community served, and weekly cadence',
          '',
          'Verified Outcomes & Budget:',
          '- Households served against annual target and approved program budget',
          '- Connected grants and campaign funding',
          '',
          'Next Quarter Priorities:',
          '- Operational milestones and volunteer or partner support needed.',
        ].join('\n'),
        prompt: `Draft a crisp one-page Program Sheet for ${safeOrg} summarizing program delivery, verified outcomes, households served, budget, and next-quarter priorities.`,
        domainLabel: 'Program Sheet',
        accentHex: '#0d9488',
        eyebrowLabel: 'Program Sheet',
        bodyLabel: 'Program sheet content',
        artifactKind: 'program_sheet',
        draftKind: 'donor_brief',
      };
    case 'meeting_minutes':
      return {
        title: 'Meeting minutes',
        subject: `${safeOrg} Meeting Minutes`,
        body: [
          `${safeOrg} Meeting Minutes`,
          `Date: ${today}`,
          '',
          'Attendees:',
          '- ',
          '',
          'Key decisions:',
          '- ',
          '',
          'Action items & owners:',
          '- ',
        ].join('\n'),
        prompt: `Draft structured meeting minutes for ${safeOrg} summarizing recent team discussions, key decisions, and clear next-step owners.`,
        domainLabel: 'Minutes',
        accentHex: '#7c3aed',
        eyebrowLabel: 'Meeting Minutes',
        bodyLabel: 'Minutes',
        artifactKind: 'meeting_minutes',
        draftKind: 'donor_brief',
      };
    case 'summary_doc':
    default:
      return {
        title: 'Summary doc',
        subject: `${safeOrg} Summary Document`,
        body: [
          `${safeOrg} Executive Summary`,
          '',
          'Mission & current focus:',
          '- ',
          '',
          'Active programs & funding priorities:',
          '- ',
          '',
          'Contact & next step:',
          '- ',
        ].join('\n'),
        prompt: `Draft a clear one-page summary document for ${safeOrg} covering mission, active programs, and current priorities using verified org records.`,
        domainLabel: 'Summary',
        accentHex: '#d97706',
        eyebrowLabel: 'Summary Doc',
        bodyLabel: 'Summary content',
        artifactKind: 'summary_doc',
        draftKind: 'donor_brief',
      };
  }
}
