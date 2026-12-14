/**
 * Canonical Corporate CSR catalog entry across all 7 workspace tabs (28 V8 cards).
 * Each room packs into a balanced 4-column V8 bento grid (`1x1 | 2x1 | 2x2 | 4x1`).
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
  people,
  room,
  type StakeholderCatalogEntry,
} from './stakeholderCardParts';

const d = (raw: string): [string, string, string, string] => {
  const [h = '', s = '', a = '', t = ''] = raw.split('|');
  return [h, s, a, t];
};
const sc = (spec: string, lin: (typeof L)[keyof typeof L], door: string) => {
  const [k = '', t = '', sp = '2x1', src = '', auth = 'auto', relay = 'corporate', st = 'figure'] =
    spec.split('|');
  return card(k, t, sp as '1x1' | '2x1' | '2x2' | '4x1', src, lin, d(door), {
    authority: auth as 'auto' | 'approve' | 'human_only',
    defaultRelayTarget: relay as 'nonprofit' | 'corporate' | 'public_site_grid',
    stencil: parseStencilSpec(st),
  });
};

const corpConnections2x1 = { ...connections, defaultSpan: '2x1' as const };
const corpCustom2x1 = { ...customWorkspaces, defaultSpan: '2x1' as const };

export const CORPORATE_CATALOG_ENTRY: StakeholderCatalogEntry = {
  kind: 'corporate',
  label: 'Company',
  primaryRooms: [
    room('home', 'CSR Overview', 'LayoutDashboard', 'primary', 0, [
      sc(
        'corp-budget-pulse|Annual CSR budget pulse|1x1|Live matching and team grant pool utilization|auto|public_site_grid|goal',
        L.csr,
        'No annual budget set|Set your annual CSR budget to track pacing.|Set budget|tab:giving',
      ),
      sc(
        'corp-participation-rate|Employee participation|1x1|Active employees giving or volunteering YTD|auto|public_site_grid|chart:spark',
        L.shifts,
        'No employee activity yet|Invite employees via Slack or CSV.|Open channels|tab:channels',
      ),
      needsYou,
      sc(
        'corp-quarterly-velocity|Quarterly giving and VTO velocity|2x1|Matched dollars and verified hours by quarter|auto|public_site_grid|chart:bars',
        L.csr,
        'No quarterly trend yet|Velocity charts populate after your first batch.|Open pool|tab:giving',
      ),
      corpConnections2x1,
    ]),
    room('giving', 'Matching Pool', 'DollarSign', 'primary', 1, [
      card(
        'csr-pool',
        'Giving pool',
        '1x1',
        'From your company 1:1 matching rules and caps',
        L.csr,
        d(
          'No giving rules yet|Set an annual pool and per-employee match cap to start matching.|Set giving rules|settings:organization-profile',
        ),
        {
          actionId: 'corporate.matching.manage_pool',
          authority: 'human_only',
          documentTitle: 'Corporate 1:1 Matching Pool and Cap Ledger.pdf',
          documentClause:
            'Human-Only Gate: Treasury disbursement batches require controller sign-off.',
          defaultRelayTarget: 'public_site_grid',
          stencil: { kind: 'chart', variant: 'donut' },
        },
      ),
      sc(
        'corp-employee-caps|Per-employee cap utilization|1x1|Annual match cap headroom and fee-cover policy|auto|corporate|chart:meters',
        L.csr,
        'No caps configured|Configure per-employee annual matching limits.|Set limits|settings:organization-profile',
      ),
      card(
        'match-ledger',
        'Matches staged',
        '2x1',
        'Employee gift receipts verified for batch payout',
        L.shifts,
        d(
          'No matches staged|Matches appear here after an employee volunteers or submits a receipt.|See nonprofits|tab:volunteering',
        ),
        {
          actionId: 'corporate.matching.approve_batch',
          authority: 'approve',
          documentTitle: 'Monthly Employee Matching Payout Batch Packet.pdf',
          documentClause:
            'Every gift receipt matched against active 501(c)(3) and CA AB 488 standing.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'actions' },
        },
      ),
      sc(
        'corp-payout-batches|Treasury disbursement batches|2x1|Settled and staged ACH batch transfers to vetted charities|human_only|nonprofit|pipeline',
        L.csr,
        'No payout batches yet|Approved matches group into monthly ACH batches.|Open receipts|tab:receipts',
      ),
      sc(
        'corp-department-matching|Matching by department|2x1|Participation and matched dollars across org units|auto|public_site_grid|chart:bars',
        L.csr,
        'No org units mapped|Import departments to compare matching engagement.|Import CSV|genesis:csv',
      ),
    ]),
    room('volunteering', 'Team Shifts', 'Users', 'primary', 2, [
      sc(
        'corp-vto-allowance|VTO hours bank|1x1|Paid Volunteer Time Off hours claimed vs annual pledge|auto|public_site_grid|goal',
        L.shifts,
        'No VTO policy set|Track paid volunteer hours across teams.|Configure VTO|settings:organization-profile',
      ),
      sc(
        'corp-upcoming-rosters|Confirmed headcount|1x1|Employees rostered on upcoming group volunteer days|approve|nonprofit|calendar',
        L.shifts,
        'No active rosters|Reserve group spots on partner charity shifts.|Browse shifts|tab:volunteering',
      ),
      sc(
        'corp-waiver-readiness|Team waiver and QR readiness|2x1|Signed liability waivers and synced Apple Wallet passes|approve|nonprofit|checklist',
        L.shifts,
        'No waivers required|Digital waivers stage automatically when employees join a shift.|Open shifts|tab:volunteering',
      ),
      card(
        'shift-holds',
        'Shift holds',
        '4x1',
        'Group volunteer rosters and verified CSR hours',
        L.shifts,
        d(
          'No shifts held|Hold spots on a nonprofit shift for your team and sync VTO hours.|Find a shift|tab:volunteering',
        ),
        {
          actionId: 'corporate.shifts.book_group',
          authority: 'approve',
          documentTitle: 'Corporate Group Volunteer Roster and VTO Sheet.pdf',
          documentClause: 'Syncs confirmed headcount and QR check-in passes to host charity.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'calendar' },
        },
      ),
    ]),
    room('impact-proof', 'Impact Proof', 'BarChart3', 'primary', 3, [
      card(
        'impact-proof-export',
        'ESG and executive impact proof',
        '2x2',
        'Citation-backed matched dollars, hours, and outcomes',
        L.csr,
        d(
          'No quarterly impact report yet|Export citation-backed CSR summaries once matches or shifts complete.|Open matching pool|tab:giving',
        ),
        {
          actionId: 'corporate.impact.export_report',
          authority: 'approve',
          documentTitle: 'Quarterly Corporate CSR and ESG Impact Proof Report.pdf',
          documentClause:
            'Every volunteer hour and matched dollar links to verified charity records.',
          defaultRelayTarget: 'public_site_grid',
          stencil: { kind: 'chart', variant: 'sankey' },
        },
      ),
      sc(
        'corp-sdg-cause-mix|Cause area and NTEE breakdown|2x1|Distribution across food security, literacy, housing, and climate|auto|public_site_grid|chart:donut',
        L.csr,
        'No cause breakdown yet|Disbursements classify automatically by IRS NTEE code.|Open pool|tab:giving',
      ),
      sc(
        'corp-verified-outcomes|Verified community outcomes|1x1|Aggregate baskets, tutoring hours, and families reached|auto|public_site_grid|figure',
        L.granteeRoom,
        'No partner outcomes shared|Connected charities stream zero-PII outcome counts here.|Open partners|tab:home',
      ),
      sc(
        'corp-board-deck-brief|CSR board slide brief|1x1|One-page cited ESG narrative for leadership review|approve|public_site_grid|figure',
        L.csr,
        'No slide brief drafted|Ask Phil to assemble your quarterly CSR leadership summary.|Open impact|tab:impact-proof',
      ),
    ]),
    room('vetting', 'Vetting & AB 488', 'ShieldCheck', 'primary', 4, [
      card(
        'verify-charity-standing',
        'Charity vetting and AB 488 checks',
        '2x1',
        'Automated IRS Pub 78 and California AB 488 verification',
        L.compliance,
        d(
          'All partner charities verified|Recipient nonprofits are screened against IRS Pub 78 and state registries.|Open vetting|tab:vetting',
        ),
        {
          actionId: 'corporate.vetting.verify_charity',
          authority: 'auto',
          documentTitle: 'CA AB 488 and IRS Pub 78 Recipient Vetting Audit.pdf',
          documentClause: 'Blocks matching payouts to revoked or delinquent registrations.',
          defaultRelayTarget: 'public_site_grid',
          stencil: { kind: 'roster' },
        },
      ),
      sc(
        'corp-sanctions-ofac-guard|IRS BMF and sanctions screen|2x1|Daily federal tax-exempt and watch-list sweep across recipients|auto|corporate|checklist',
        L.compliance,
        'Zero watch-list flags|Every EIN is screened before entering a payout batch.|Open vetting|tab:vetting',
      ),
      sc(
        'corp-pending-nominations|Employee charity nominations|2x1|New 501(c)(3) organizations nominated by staff for approval|approve|nonprofit|actions',
        L.approvals,
        'No pending nominations|Employee nominations stage here after passing AB 488 checks.|Open overview|tab:home',
      ),
      sc(
        'corp-holdback-exceptions|Auto-hold and delinquency guard|2x1|Payouts held automatically on lapsed RRF-1 or state filings|human_only|corporate|figure',
        L.compliance,
        'Zero payouts held|Delinquent state registrations pause automatically before ACH release.|Open pool|tab:giving',
      ),
    ]),
    room('receipts', 'Receipts', 'FileText', 'primary', 5, [
      card(
        'consolidated-receipts',
        'Consolidated tax receipt archive',
        '2x1',
        'Verified sponsorship and matching-gift 501(c)(3) letters',
        L.csr,
        d(
          'No archived receipts yet|Completed matching payouts store substantiated 501(c)(3) receipts here.|Open receipts|tab:receipts',
        ),
        {
          actionId: 'corporate.receipts.archive',
          authority: 'auto',
          documentTitle: 'Consolidated Corporate 501(c)(3) Tax Substantiation Archive.pdf',
          documentClause: 'Indexed by EIN and fiscal quarter for accounting close.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'feed' },
        },
      ),
      sc(
        'corp-irs-1771-audit|IRS Pub 1771 substantiation check|2x1|Quid-pro-quo disclosure and EIN match on every acknowledgment|auto|corporate|checklist',
        L.compliance,
        'No unsubstantiated payouts|Phil verifies goods-or-services language on all receipts.|Open receipts|tab:receipts',
      ),
      sc(
        'corp-fee-coverage-ledger|Processing fee coverage ledger|2x1|Covered ACH and card fees ensuring 100% net delivery to charities|auto|corporate|chart:bars',
        L.csr,
        'No fee rows yet|Fee-coverage records reconcile directly to treasury statements.|Open pool|tab:giving',
      ),
      sc(
        'corp-controller-close-pack|Quarterly controller close packet|2x1|GL journal export and tax substantiation ZIP for finance close|human_only|corporate|checklist',
        L.csr,
        'No quarter closed yet|Export reconciled CSR journal lines for NetSuite or QuickBooks.|Open receipts|tab:receipts',
      ),
    ]),
  ],
  moreRooms: [
    room('channels', 'Slack and MCP', 'Zap', 'more', 10, [
      people,
      sc(
        'corp-slack-bot-feed|Slack giving and VTO channel|2x1|Shift sign-ups and 1-tap match submissions from Slack|approve|corporate|feed',
        L.shifts,
        'Slack not connected|Connect Slack so employees claim shifts and submit matches in channel.|Connect Slack|settings:integrations',
      ),
      sc(
        'corp-mcp-agent-policy|MCP and Phil enterprise guardrails|2x1|Scoped read and stage permissions for enterprise agents|human_only|corporate|checklist',
        L.approvals,
        'MCP disabled|Enable read-and-stage MCP access with Human-Only treasury gates.|Open settings|settings:integrations',
      ),
      corpCustom2x1,
    ]),
    ROOMS_SETTINGS,
  ],
};
