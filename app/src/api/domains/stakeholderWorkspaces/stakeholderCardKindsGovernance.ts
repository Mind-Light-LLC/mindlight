/**
 * Catalog entry for the board (Fiduciary Oversight) stakeholder discipline.
 * Every workspace tab packs cleanly into a 4-column V8 bento grid (`1x1 | 2x1 | 2x2 | 4x1`).
 * Zero `any`, zero em dashes.
 */
import { BOARD_FIDUCIARY_LOG_ROOM } from './stakeholderCardKindsCharityMore';
import {
  L,
  ROOMS_SETTINGS,
  card,
  connections,
  customWorkspaces,
  needsYou,
  room,
  type StakeholderCatalogEntry,
} from './stakeholderCardParts';

export { FOUNDATION_CATALOG_ENTRY } from './stakeholderCardKindsFoundation';

const d = (raw: string): [string, string, string, string] => {
  const [h = '', s = '', a = '', t = ''] = raw.split('|');
  return [h, s, a, t];
};

const boardConnections2x1 = { ...connections, defaultSpan: '2x1' as const };
const boardCustom2x1 = { ...customWorkspaces, defaultSpan: '2x1' as const };

export const BOARD_CATALOG_ENTRY: StakeholderCatalogEntry = {
  kind: 'board',
  label: 'Board member',
  primaryRooms: [
    room('home', 'Board Overview', 'LayoutDashboard', 'primary', 0, [
      card(
        'board-runway-kpi',
        'Operating runway months',
        '1x1',
        'Unrestricted cash divided by trailing 90-day burn',
        L.granteeRoom,
        d(
          'Runway pending|Connect bank accounts to compute live operating runway.|Open cash|tab:fiduciary',
        ),
        {
          authority: 'auto',
          defaultRelayTarget: 'board',
          stencil: { kind: 'chart', variant: 'spark' },
        },
      ),
      card(
        'board-990-ratio-kpi',
        'Program expense ratio',
        '1x1',
        'Live Form 990 Part IX program vs overhead split',
        L.compliance,
        d(
          'Ratios pending|Categorize expenses to monitor Part IX functional split.|Open audit|tab:audit-review',
        ),
        {
          authority: 'auto',
          defaultRelayTarget: 'board',
          stencil: { kind: 'chart', variant: 'strip' },
        },
      ),
      needsYou,
      card(
        'risk-exceptions',
        'Risk and disallowed-cost triage',
        '2x1',
        'Covenant exceptions and concentration alerts',
        L.approvals,
        d(
          'No covenant exceptions|Disallowed-cost flags and overdue filings surface here before board meetings.|Open overview|tab:home',
        ),
        {
          actionId: 'board.risk.review_exceptions',
          authority: 'approve',
          documentTitle: 'Fiduciary Risk and Grant Covenant Exception Memo.pdf',
          documentClause:
            'Pre-close isolation of disallowed expenses verified against grant terms.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'actions' },
        },
      ),
      boardConnections2x1,
    ]),
    room('fiduciary', 'Cash & Runway', 'DollarSign', 'primary', 1, [
      card(
        'board-financials',
        'Unrestricted vs restricted cash',
        '2x2',
        'Shared by the nonprofit through your board grant',
        L.granteeRoom,
        d(
          'Nothing shared yet|The nonprofit has not shared financial summaries with the board.|Ask for access|settings:integrations',
        ),
        {
          actionId: 'board.finance.runway_posture',
          authority: 'auto',
          documentTitle: 'Fiduciary Cash and Restricted Net Assets Posture.pdf',
          documentClause: 'Summary-tier fiduciary view with zero client or survivor PII.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'chart', variant: 'donut' },
        },
      ),
      card(
        'board-reserve-floor',
        '90-day board reserve policy',
        '2x1',
        'Unrestricted liquidity vs board-mandated operating floor',
        L.granteeRoom,
        d(
          'No reserve policy set|Set a minimum operating cash floor for board monitoring.|Open committees|tab:packets',
        ),
        { authority: 'auto', defaultRelayTarget: 'board', stencil: { kind: 'goal' } },
      ),
      card(
        'board-restricted-covenants',
        'Restricted fund release schedule',
        '2x1',
        'FASB ASC 958 net-asset releases and expiring grant pools',
        L.granteeRoom,
        d(
          'No restricted pools|Restricted awards and covenant deadlines display here.|Open cash|tab:fiduciary',
        ),
        {
          authority: 'auto',
          defaultRelayTarget: 'foundation',
          stencil: { kind: 'chart', variant: 'gantt' },
        },
      ),
    ]),
    room('audit-review', '990 & Audit', 'FileText', 'primary', 2, [
      card(
        'review-form-ratios',
        'Form 990 and functional expense audit',
        '2x2',
        'Part IX ratios, Schedule A/B/O, and CA AB 488',
        L.compliance,
        d(
          'No Form 990 draft staged|Functional expense ratios and Schedule O drafts appear here for audit review.|Open packets|tab:packets',
        ),
        {
          actionId: 'board.compliance.review_990',
          authority: 'human_only',
          documentTitle: 'IRS Form 990 Part IX Functional Expense Audit Copy.pdf',
          documentClause:
            'Human-Only Fiduciary Gate: Verifies program vs admin vs fundraising split.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'chart', variant: 'donut' },
        },
      ),
      card(
        'board-public-support-test',
        'Schedule A public support test',
        '2x1',
        'Rolling 5-year 33.3% public charity support threshold',
        L.compliance,
        d(
          'Schedule A pending|Donor concentration is checked against the 2% tipping rule.|Open audit|tab:audit-review',
        ),
        {
          authority: 'auto',
          defaultRelayTarget: 'board',
          stencil: { kind: 'chart', variant: 'area' },
        },
      ),
      card(
        'board-ab488-standing',
        'CA AB 488 and RRF-1 registry standing',
        '2x1',
        'State Attorney General charitable trust and SOS currency',
        L.compliance,
        d(
          'Registry verified|State charitable solicitation registrations verify automatically.|Open audit|tab:audit-review',
        ),
        {
          authority: 'human_only',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'checklist' },
        },
      ),
    ]),
    room('packets', 'Committees', 'Users', 'primary', 3, [
      card(
        'sign-finance-packet',
        'Finance committee packet sign-off',
        '2x1',
        'Monthly and quarterly statements tied to Plaid and QBO',
        L.granteeRoom,
        d(
          'No packet awaiting sign-off|Finance committee packets staged by the executive director land here.|Open committees|tab:packets',
        ),
        {
          actionId: 'board.governance.sign_packet',
          authority: 'human_only',
          documentTitle: 'Finance Committee Fiduciary Packet and Treasurer Sign-Off.pdf',
          documentClause: 'Human-Only Gate: Records credentialed board committee attestation.',
          defaultRelayTarget: 'foundation',
          stencil: { kind: 'actions' },
        },
      ),
      card(
        'board-audit-committee-docket',
        'Audit committee CPA engagement',
        '2x1',
        'Independent auditor letter, trial balance, and PBC checklist',
        L.compliance,
        d(
          'No active audit docket|Track external CPA engagement milestones and management letters.|Open audit|tab:audit-review',
        ),
        { authority: 'human_only', defaultRelayTarget: 'board', stencil: { kind: 'checklist' } },
      ),
      card(
        'board-exec-comp-review',
        'Governance and executive review',
        '2x1',
        'IRS comparability data and annual ED evaluation minutes',
        L.approvals,
        d(
          'Annual review complete|Rebuttable-presumption compensation benchmarks archive here.|Open resolutions|tab:resolutions',
        ),
        { authority: 'human_only', defaultRelayTarget: 'board', stencil: { kind: 'checklist' } },
      ),
      boardCustom2x1,
    ]),
    room('resolutions', 'Resolutions', 'ShieldCheck', 'primary', 4, [
      card(
        'board-approvals',
        'Board resolutions and minutes',
        '2x1',
        'From formal resolutions staged for board vote',
        L.approvals,
        d(
          'No votes pending|Formal resolutions for budgets, signatories, and audits appear here.|Open approvals|tab:home',
        ),
        {
          actionId: 'board.governance.record_resolution',
          authority: 'human_only',
          documentTitle: 'Formal Board Resolution Roll-Call and Minutes.pdf',
          documentClause: 'Human-Only Gate: Archives signed resolution PDF to Memory and files.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'actions' },
        },
      ),
      card(
        'board-quorum-tracker',
        'Roll-call quorum and voting status',
        '2x1',
        'Director attendance, recusals, and recorded aye/nay votes',
        L.approvals,
        d(
          'No active roll call|Quorum thresholds verify against bylaws before closing a vote.|Open resolutions|tab:resolutions',
        ),
        { authority: 'human_only', defaultRelayTarget: 'board', stencil: { kind: 'roster' } },
      ),
      card(
        'board-signed-minutes-vault',
        'Adopted minutes and bylaws archive',
        '4x1',
        'Immutable signed board packets indexed by meeting date',
        L.auditLog,
        d(
          'No archived minutes yet|Adopted resolutions seal automatically to the fiduciary archive.|Open log|tab:fiduciary-log',
        ),
        { authority: 'auto', defaultRelayTarget: 'foundation', stencil: { kind: 'feed' } },
      ),
    ]),
  ],
  moreRooms: [BOARD_FIDUCIARY_LOG_ROOM, ROOMS_SETTINGS],
};
