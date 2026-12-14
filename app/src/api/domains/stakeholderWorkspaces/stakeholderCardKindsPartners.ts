/**
 * Catalog entry for the donor/volunteer discipline (re-exporting corporate and beneficiary).
 * Every workspace tab packs cleanly into a 4-column V8 bento grid (`1x1 | 2x1 | 2x2 | 4x1`).
 * Zero `any`, zero em dashes.
 */
import {
  L,
  ROOMS_SETTINGS,
  card,
  connections,
  customWorkspaces,
  room,
  type StakeholderCatalogEntry,
} from './stakeholderCardParts';

export { BENEFICIARY_CATALOG_ENTRY } from './stakeholderCardKindsBeneficiary';
export { CORPORATE_CATALOG_ENTRY } from './stakeholderCardKindsCorporate';

const donorConnections1x1 = { ...connections, defaultSpan: '1x1' as const };
const donorCustom1x1 = { ...customWorkspaces, defaultSpan: '1x1' as const };
const donorConnections4x1 = { ...connections, defaultSpan: '4x1' as const };

export const DONOR_CATALOG_ENTRY: StakeholderCatalogEntry = {
  kind: 'donor',
  label: 'Donor and volunteer',
  primaryRooms: [
    room('home', 'My Giving', 'Heart', 'primary', 0, [
      card(
        'my-gifts',
        'Giving history and fund impact',
        '2x2',
        'From gifts recorded by the nonprofits you support',
        L.donors,
        [
          'No gifts yet',
          'Gifts you make to connected nonprofits show here with fund outcomes.',
          'Find a nonprofit',
          'settings:integrations',
        ],
        {
          actionId: 'donors.giving.view_history',
          authority: 'auto',
          documentTitle: 'Personal Giving History and Restricted Fund Impact.pdf',
          documentClause: 'Ties every contribution to its designated fund and verified outcomes.',
          defaultRelayTarget: 'corporate',
          stencil: { kind: 'chart', variant: 'bars' },
        },
      ),
      card(
        'employer-match-trigger',
        'Employer match trigger',
        '2x1',
        'Submit verified receipts to your company CSR pool',
        L.csr,
        [
          'No pending employer matches',
          'Submit any verified 501(c)(3) gift receipt to your employer in one click.',
          'Open receipts',
          'tab:tax-receipts',
        ],
        {
          actionId: 'donors.matching.request_match',
          authority: 'approve',
          documentTitle: '1:1 Employer Matching Gift Submission Packet.pdf',
          documentClause: 'Pairs official 501(c)(3) receipt with active CA AB 488 standing.',
          defaultRelayTarget: 'corporate',
          stencil: { kind: 'actions' },
        },
      ),
      donorConnections1x1,
      donorCustom1x1,
    ]),
    room('volunteering', 'Volunteer Shifts', 'Calendar', 'primary', 1, [
      card(
        'reserve-volunteer-shift',
        'Volunteer shift discovery and reservation',
        '2x1',
        'Browse, claim, or reschedule local nonprofit shifts',
        L.volunteer,
        [
          'No shifts reserved yet',
          'Claim an upcoming pantry, tutoring, or community event slot.',
          'Browse shifts',
          'tab:volunteering',
        ],
        {
          actionId: 'donors.shifts.reserve',
          authority: 'approve',
          documentTitle: 'Volunteer Shift Confirmation and Arrival Brief.pdf',
          documentClause: 'Updates host charity roster and syncs Apple Wallet QR check-in code.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'calendar' },
        },
      ),
      card(
        'my-hours',
        'Verified volunteer hours log',
        '2x1',
        'QR-verified hours for employer VTO and service credit',
        L.volunteer,
        [
          'No hours logged',
          'Verified volunteer hours appear here automatically after QR check-in.',
          'Find a shift',
          'settings:integrations',
        ],
        {
          actionId: 'donors.shifts.hours_log',
          authority: 'auto',
          documentTitle: 'Official QR-Verified Volunteer Service Transcript.pdf',
          documentClause: 'Accepted for employer Volunteer Time Off (VTO) and matching grants.',
          defaultRelayTarget: 'corporate',
          stencil: { kind: 'chart', variant: 'area' },
        },
      ),
      card(
        'donor-digital-waivers',
        'Digital waivers and site clearances',
        '2x1',
        'Signed liability waivers and youth-mentor clearances on file',
        L.volunteer,
        [
          'No waivers pending',
          'Sign once digitally before arrival instead of paper clipboards.',
          'Open shifts',
          'tab:volunteering',
        ],
        { authority: 'approve', defaultRelayTarget: 'nonprofit', stencil: { kind: 'checklist' } },
      ),
      card(
        'donor-team-invites',
        'Coworker and friend shift invites',
        '2x1',
        'Group spots shared with colleagues or family members',
        L.volunteer,
        [
          'No group invites active',
          'Share an upcoming volunteer shift link by iMessage.',
          'Browse shifts',
          'tab:volunteering',
        ],
        { authority: 'approve', defaultRelayTarget: 'corporate', stencil: { kind: 'actions' } },
      ),
    ]),
    room('tax-receipts', 'Tax Receipts', 'FileText', 'primary', 2, [
      card(
        'download-tax-receipts',
        'Instant 501(c)(3) tax receipt download',
        '2x2',
        'Individual receipts and consolidated year-end IRS summary',
        L.donors,
        [
          'No tax receipts yet',
          'Official 501(c)(3) acknowledgments and annual summaries land here.',
          'Open giving',
          'tab:home',
        ],
        {
          actionId: 'donors.receipts.download',
          authority: 'auto',
          documentTitle: 'Consolidated Year-End IRS 501(c)(3) Tax Summary.pdf',
          documentClause: 'IRS Pub 1771 compliant electronic substantiation with EIN verification.',
          defaultRelayTarget: 'corporate',
          stencil: { kind: 'chart', variant: 'donut' },
        },
      ),
      card(
        'donor-irs-1771-summary',
        'IRS Pub 1771 deductibility breakdown',
        '2x1',
        '100% deductible gifts vs event ticket fair-market value',
        L.donors,
        [
          'No tax year summary yet',
          'Deductible totals calculate automatically across all receipts.',
          'Open giving',
          'tab:home',
        ],
        {
          authority: 'auto',
          defaultRelayTarget: 'donor',
          stencil: { kind: 'chart', variant: 'strip' },
        },
      ),
      card(
        'donor-daf-employer-archive',
        'DAF and employer-matched archive',
        '2x1',
        'Non-deductible DAF grants tracked separately from personal gifts',
        L.csr,
        [
          'No DAF or matched rows',
          'Employer matches and DAF grants stay cleanly separated for CPA review.',
          'Open receipts',
          'tab:tax-receipts',
        ],
        {
          authority: 'auto',
          defaultRelayTarget: 'corporate',
          stencil: { kind: 'chart', variant: 'bars' },
        },
      ),
    ]),
    room('impact-updates', 'Impact Updates', 'Layers', 'primary', 3, [
      card(
        'donor-funded-outcomes',
        'Outcomes funded by your gifts',
        '2x1',
        'Zero-PII service counts reported by funds you supported',
        L.granteeRoom,
        [
          'No fund outcomes posted',
          'Charities share verified service counts tied to your designated fund.',
          'Open giving',
          'tab:home',
        ],
        { authority: 'auto', defaultRelayTarget: 'donor', stencil: { kind: 'figure' } },
      ),
      card(
        'donor-program-stories',
        'Quarterly stewardship briefings',
        '2x1',
        'Cited field dispatches and milestone updates from partner orgs',
        L.grants2way,
        [
          'No briefings yet',
          'Quarterly stewardship updates from supported charities land here.',
          'Open giving',
          'tab:home',
        ],
        { authority: 'auto', defaultRelayTarget: 'donor', stencil: { kind: 'feed' } },
      ),
      donorConnections4x1,
    ]),
    room('wallet-pass', 'Wallet Pass', 'CreditCard', 'primary', 4, [
      card(
        'supporter-wallet-pass',
        'Apple Wallet Supporter Pass',
        '1x1',
        'Live .pkpass with QR check-in, next shift, and YTD hours',
        L.volunteer,
        [
          'Pass ready to add',
          'Add your Supporter and Volunteer pass to Apple Wallet for 1-tap check-in.',
          'Open wallet pass',
          'tab:wallet-pass',
        ],
        {
          actionId: 'donors.mobile.wallet_pass',
          authority: 'auto',
          documentTitle: 'Supporter and Volunteer Apple Wallet Pass Manifest.pdf',
          documentClause: 'Carries signed QR check-in token and verified YTD service hours.',
          defaultRelayTarget: 'donor',
          stencil: { kind: 'setup' },
        },
      ),
      card(
        'donor-qr-checkin-status',
        'Express QR check-in token',
        '1x1',
        'Rotating signed check-in code for Saturday arrival',
        L.volunteer,
        [
          'No active shift QR',
          'Reserve a shift to activate express on-site QR check-in.',
          'Open shifts',
          'tab:volunteering',
        ],
        { authority: 'auto', defaultRelayTarget: 'nonprofit', stencil: { kind: 'figure' } },
      ),
      card(
        'donor-pass-notifications',
        'Lock-screen shift and gate alerts',
        '2x1',
        'Geo-fenced bay arrival instructions and weather updates',
        L.volunteer,
        [
          'Alerts ready',
          'Pass notifications surface parking and bay details 2 hours before arrival.',
          'Open pass',
          'tab:wallet-pass',
        ],
        { authority: 'auto', defaultRelayTarget: 'donor', stencil: { kind: 'figure' } },
      ),
      card(
        'donor-imessage-commands',
        'iMessage quick actions with Phil',
        '4x1',
        'Text Phil for instant tax PDFs, shift swaps, or match links',
        L.volunteer,
        [
          'iMessage ready',
          'Ask Phil by text for your YTD receipt packet or next shift address.',
          'Open settings',
          'settings:organization-profile',
        ],
        { authority: 'auto', defaultRelayTarget: 'donor', stencil: { kind: 'setup' } },
      ),
    ]),
  ],
  moreRooms: [ROOMS_SETTINGS],
};
