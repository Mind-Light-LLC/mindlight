/**
 * Catalog entry for the foundation (Grantmakers and Program Officers) discipline.
 * Every workspace tab packs cleanly into a 4-column V8 bento grid (`1x1 | 2x1 | 2x2 | 4x1`).
 * Zero `any`, zero em dashes.
 */
import {
  L,
  ROOMS_SETTINGS,
  card,
  connections,
  customWorkspaces,
  needsYou,
  parseStencilSpec,
  room,
  type StakeholderCatalogEntry,
} from './stakeholderCardParts';

const d = (raw: string): [string, string, string, string] => {
  const [h = '', s = '', a = '', t = ''] = raw.split('|');
  return [h, s, a, t];
};

const fc = (spec: string, lin: (typeof L)[keyof typeof L], door: string) => {
  const [k = '', t = '', sp = '2x1', src = '', auth = 'auto', relay = 'foundation', st = 'figure'] =
    spec.split('|');
  return card(k, t, sp as '1x1' | '2x1' | '2x2' | '4x1', src, lin, d(door), {
    authority: auth as 'auto' | 'approve' | 'human_only',
    defaultRelayTarget: relay as 'nonprofit' | 'foundation' | 'public_site_grid',
    stencil: parseStencilSpec(st),
  });
};

const fndConnections2x1 = { ...connections, defaultSpan: '2x1' as const };
const fndCustom2x1 = { ...customWorkspaces, defaultSpan: '2x1' as const };

export const FOUNDATION_CATALOG_ENTRY: StakeholderCatalogEntry = {
  kind: 'foundation',
  label: 'Foundation',
  primaryRooms: [
    room('home', 'Home', 'LayoutDashboard', 'primary', 0, [
      card(
        'portfolio-overview',
        'Multi-grantee portfolio dashboard',
        '2x1',
        'Committed dollars, milestones, and compliance across grantees',
        L.granteeRoom,
        d(
          'No active grantees yet|Connect grantee rooms to monitor milestones and standing in one view.|Invite a grantee|settings:integrations',
        ),
        {
          actionId: 'foundations.portfolio.overview',
          authority: 'auto',
          documentTitle: 'Foundation Multi-Grantee Portfolio Summary.pdf',
          documentClause: 'Aggregated from signed grantee rooms with zero spreadsheet copying.',
          defaultRelayTarget: 'public_site_grid',
          stencil: { kind: 'chart', variant: 'bars' },
        },
      ),
      needsYou,
      fc(
        'fnd-payout-pace|Annual 5% qualifying payout pace|2x1|Disbursed vs committed awards against annual docket target|auto|foundation|goal',
        L.rfps,
        'No docket target set|Track annual grantmaking pace across program portfolios.|Open calls|tab:rfps',
      ),
      fndCustom2x1,
    ]),
    room('rfps', 'Open calls', 'Megaphone', 'primary', 1, [
      card(
        'rfp-list',
        'Requests for proposals',
        '4x1',
        'From calls your foundation published',
        L.rfps,
        d(
          'No open calls|Publish a request for proposals to invite grantees.|Create a call|tab:rfps',
        ),
        { stencil: { kind: 'pipeline' } },
      ),
      fc(
        'fnd-applicant-fit-queue|LOI and eligibility screening queue|2x1|Submitted applications checked against NTEE, geography, and AB 488|approve|foundation|actions',
        L.rfps,
        'No LOIs in review|Incoming proposals auto-screen for 501(c)(3) and geography fit.|Open calls|tab:rfps',
      ),
      fc(
        'fnd-award-pool-allocation|Unallocated docket pool by area|2x1|Remaining budget across food security, youth, and stability dockets|auto|foundation|chart:meters',
        L.rfps,
        'No pool breakdown|Allocate RFP budgets across program officer dockets.|Open calls|tab:rfps',
      ),
    ]),
    room('grantees', 'Grantee rooms', 'Building2', 'primary', 2, [
      card(
        'grantee-room',
        'Grantee rooms',
        '2x2',
        'Read-only, shared by each grantee',
        L.granteeRoom,
        d(
          'No grantee rooms yet|A grantee shares a read-only room with you after you connect.|Invite a grantee|settings:integrations',
        ),
        { stencil: { kind: 'roster' } },
      ),
      fndConnections2x1,
      fc(
        'fnd-milestone-heatmap|Quarterly milestone velocity|2x1|On-track vs at-risk deliverables across active bilateral grants|auto|foundation|pipeline',
        L.granteeRoom,
        'No milestones due|Grantee milestone completion updates live from shared rooms.|Open grantees|tab:grantees',
      ),
    ]),
    room('drawdowns', 'Drawdowns', 'DollarSign', 'primary', 3, [
      card(
        'verify-drawdowns',
        'Verified drawdown and clause audit',
        '2x1',
        'Live grantee spend checked against agreement clauses',
        L.granteeRoom,
        d(
          'No drawdowns submitted|Grantee ledger drawdowns tied to grant clauses appear here.|Open grantees|tab:grantees',
        ),
        {
          actionId: 'foundations.drawdowns.verify',
          authority: 'approve',
          documentTitle: 'Grant Agreement Clause and Drawdown Verification.pdf',
          documentClause: 'Zero disallowed charges; vouchers reconciled to grantee books.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'chart', variant: 'meters' },
        },
      ),
      card(
        'approve-tranche',
        'Tranche release and renewal approval',
        '2x1',
        'Next-quarter disbursement and renewal sign-off',
        L.approvals,
        d(
          'No tranche releases pending|Disbursement packets unlock once milestone and AB 488 gates pass.|Open drawdowns|tab:drawdowns',
        ),
        {
          actionId: 'foundations.grants.approve_tranche',
          authority: 'human_only',
          documentTitle: 'Grant Tranche Disbursement Authorization Packet.pdf',
          documentClause: 'Human-Only Gate: Program Officer sign-off required to release funds.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'actions' },
        },
      ),
      fc(
        'fnd-clause-variance-guard|Budget line-item variance check|2x1|Flags >10% budget shifts requiring formal amendment|approve|nonprofit|chart:bars',
        L.granteeRoom,
        'Zero variance exceptions|All active grantee budgets sit within approved line tolerances.|Open drawdowns|tab:drawdowns',
      ),
      fc(
        'fnd-wire-disbursement-log|Released tranche wire schedule|2x1|Settled and scheduled grant disbursements by fiscal quarter|human_only|foundation|calendar',
        L.approvals,
        'No wires scheduled|Approved tranches stage wire instructions for foundation finance.|Open drawdowns|tab:drawdowns',
      ),
    ]),
    room('compliance-standing', 'Compliance', 'ShieldCheck', 'primary', 4, [
      card(
        'grantee-standing',
        'Grantee 501(c)(3) and AB 488 standing',
        '2x1',
        'Automated IRS Pub 78, Form 990, and CA AB 488 sweep',
        L.compliance,
        d(
          'No compliance exceptions|Active tax-exempt status and state registration verify automatically.|Open compliance|tab:compliance-standing',
        ),
        {
          actionId: 'foundations.compliance.check_standing',
          authority: 'auto',
          documentTitle: 'Portfolio IRS Pub 78 and CA AB 488 Standing Certificate.pdf',
          documentClause: 'Verified against federal BMF and California AG Registry.',
          defaultRelayTarget: 'public_site_grid',
          stencil: { kind: 'roster' },
        },
      ),
      fc(
        'fnd-990-currency-check|Grantee Form 990 and audit currency|2x1|Latest IRS Form 990 and single-audit filing dates on record|auto|foundation|checklist',
        L.compliance,
        'All filings current|Tracks 990 filing currency across every active grantee room.|Open compliance|tab:compliance-standing',
      ),
      fc(
        'fnd-expenditure-responsibility|IRS expenditure responsibility and Pub 78 log|4x1|Time-stamped pre-grant inquiry certificates for foundation audit|auto|foundation|feed',
        L.auditLog,
        'Certificates archived|Pre-disbursement IRS Pub 78 checks seal to an immutable ledger.|Open compliance|tab:compliance-standing',
      ),
    ]),
    room('site-visits', 'Site Visits', 'Calendar', 'primary', 5, [
      card(
        'site-visit-notes',
        'Site visit and grantee room handoff',
        '2x1',
        'Observations, clarifications, and shared follow-ups',
        L.granteeRoom,
        d(
          'No site visits logged|Record site visit observations and stage clarifications to the grantee room.|Log a visit|tab:site-visits',
        ),
        {
          actionId: 'foundations.visits.manage_notes',
          authority: 'approve',
          documentTitle: 'Site Visit Observation and Shared Grantee Handoff.pdf',
          documentClause: 'Shared messages carry full provenance in both workspaces.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'feed' },
        },
      ),
      fc(
        'fnd-upcoming-visit-docket|Scheduled field visits and pre-briefs|2x1|Program officer calendar with Phil 1-page grantee pre-briefs|auto|foundation|calendar',
        L.granteeRoom,
        'No upcoming visits|Schedule a site walkthrough and Phil prepares a cited pre-brief.|Open visits|tab:site-visits',
      ),
      fc(
        'fnd-grantee-clarifications|Shared Q&A and follow-up items|4x1|Two-way clarification threads synced directly to grantee EDs|approve|nonprofit|actions',
        L.grants2way,
        'Zero open questions|All pre-renewal clarifications have been answered with citations.|Open grantees|tab:grantees',
      ),
    ]),
    room('citation-trail', 'Citation Trail', 'Route', 'primary', 6, [
      card(
        'inspect-citations',
        'Citation-linked impact report review',
        '4x1',
        'Drill from headline outcomes to redacted bank lines and intake logs',
        L.granteeRoom,
        d(
          'No impact citations yet|Submitted grantee reports link every outcome number to verified source rows.|Open citation trail|tab:citation-trail',
        ),
        {
          actionId: 'foundations.impact.inspect_citations',
          authority: 'auto',
          documentTitle: 'End-to-End Outcome Citation Lineage Report.pdf',
          documentClause: 'Cryptographic receipt chain from site check-in to ED report sign-off.',
          defaultRelayTarget: 'public_site_grid',
          stencil: { kind: 'feed' },
        },
      ),
      fc(
        'fnd-zero-pii-attestation|Beneficiary zero-PII boundary proof|2x1|Confirms household identities remain hashed and unreadable to funders|auto|foundation|figure',
        L.compliance,
        'Zero-PII enforced|Foundation views receive verified aggregates only, never client PII.|Open trail|tab:citation-trail',
      ),
      fc(
        'fnd-outcome-cost-efficiency|Verified cost-per-outcome benchmarks|2x1|Reconciled grant dollars per household served across cohorts|auto|foundation|figure',
        L.granteeRoom,
        'Benchmarks pending|Computes cost-per-outcome directly from verified drawdowns.|Open trail|tab:citation-trail',
      ),
    ]),
  ],
  moreRooms: [
    room('reports', 'Reports', 'BarChart3', 'more', 11, [
      fc(
        'fnd-board-docket-pack|Foundation board docket packet|2x1|Renewal recommendations and portfolio impact roll-up for trustees|approve|public_site_grid|checklist',
        L.granteeRoom,
        'No docket staged|Assemble citation-backed trustee packets in one click.|Open reports|tab:reports',
      ),
      fc(
        'fnd-990pf-payout-schedule|Form 990-PF Part XIV grant schedule|2x1|Recipient EINs, purposes, and paid amounts formatted for tax filing|human_only|foundation|chart:donut',
        L.compliance,
        'Schedule ready|Exports verified grant disbursements for Form 990-PF preparation.|Open reports|tab:reports',
      ),
      customWorkspaces,
    ]),
    ROOMS_SETTINGS,
  ],
};
