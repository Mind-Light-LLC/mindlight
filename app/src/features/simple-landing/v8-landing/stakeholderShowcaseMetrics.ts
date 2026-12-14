import type {
  NonDefaultStakeholderKind,
  ShowcaseCardMetric,
  ShowcaseChartKind,
} from './stakeholderShowcaseData';

const SYNCED_ISO = '2026-12-05T18:00:00.000Z';
type ActionKind = ShowcaseCardMetric['stagedAction']['actionKind'];

interface CompactMetricInput {
  stat: string;
  unit: string;
  pill: string;
  tone: 'ok' | 'warn';
  summary: string;
  chart: ShowcaseChartKind;
  series: string;
  table: string;
  cite: string;
  kind: ActionKind;
  act: string;
}

function m(input: CompactMetricInput): ShowcaseCardMetric {
  const [colsRaw = 'Item;Detail;Status', ...rowsRaw] = input.table.split('|');
  const [c1 = 'Item', c2 = 'Detail', c3 = 'Status'] = colsRaw.split(';');
  const [
    citationToken = 'record:1',
    citationTable = 'org_assertions',
    fLabel = 'Scope',
    fVal = '',
  ] = input.cite.split(';');
  const [title = '', subtitle = '', beforeVal = 'Staged', afterVal = 'Confirmed'] =
    input.act.split(';');
  return {
    stat: input.stat,
    unit: input.unit,
    pill: input.pill,
    pillTone: input.tone,
    summary: input.summary,
    chartKind: input.chart,
    series: input.series.split('|').map((s) => {
      const [label = '', val = '0', formatted = ''] = s.split(':');
      return { label, value: Number(val), formatted };
    }),
    workbenchCols: [c1, c2, c3],
    workbenchRows: rowsRaw.map((r) => {
      const [r1 = '', r2 = '', r3 = ''] = r.split(';');
      return [r1, r2, r3] as const;
    }),
    citationToken,
    citationTable,
    citationFields: [{ label: fLabel, value: fVal }],
    stagedAction: {
      id: `act-${citationToken.replace(/[^a-z0-9]/gi, '-')}`,
      actionKind: input.kind,
      title,
      subtitle,
      beforeDiff: [{ label: 'Before', value: beforeVal }],
      afterDiff: [{ label: 'After', value: afterVal }],
      recordUpdatedAtIso: SYNCED_ISO,
      stagedAtIso: SYNCED_ISO,
      undoWindowSeconds: 30,
      citations: [citationToken],
    },
  };
}

const ROLE_CARD_METRICS: Readonly<Record<string, ShowcaseCardMetric>> = {
  'board:needs-you': m({
    stat: '2',
    unit: 'fiduciary votes',
    pill: 'Needs vote',
    tone: 'warn',
    summary: 'Q4 Pantry Reserve release ($48K) and Form 990 schedule sign-off.',
    chart: 'bars',
    series: 'Reserve:48:$48K|Audit:15:$15K|990 Sign:100:Ready',
    table:
      'Resolution;Threshold;Status|Q4 Pantry Reserve ($48,000);Majority quorum;Awaiting treasurer|FY2025 Form 990 Copy;Officer sign-off;Ready',
    cite: 'governance:board-vote-q4;governed_actions;Scope;board_fiduciary · $48,000 reserve',
    kind: 'board_allocation',
    act: 'Approve $48,000 Pantry Reserve Release;Stamps fiduciary vote onto governed_actions with 90-day reserve floor check.;Staged · 6 of 7 votes;Approved · 7 of 7 quorum',
  }),
  'board:board-financials': m({
    stat: '$412K',
    unit: '6.4 mo runway',
    pill: 'Board grant',
    tone: 'ok',
    summary: 'Unrestricted operating cash, restricted grant balances, and reserve floor.',
    chart: 'donut',
    series: 'Unrestricted:248:$248K|Youth Grant:116:$116K|Reserve:48:$48K',
    table:
      'Fund;Balance;Restriction|Operating Checking;$248,400;Unrestricted|Youth Mentorship Award;$116,000;Purpose restricted',
    cite: 'finance:oak-funds-q4;org_assertions;Runway;6.4 months above 3.0x floor',
    kind: 'board_packet',
    act: 'Publish Q4 Treasurer Financial Attestation;Attaches verified fund balances to the December board packet.;Draft treasurer note;Signed attestation in packet',
  }),
  'board:board-approvals': m({
    stat: '7 / 7',
    unit: 'trustees active',
    pill: 'Quorum met',
    tone: 'ok',
    summary: 'Annual conflict disclosures and officer sign-off routing.',
    chart: 'meters',
    series: 'Disclosures signed:100:7/7|Packet reviewed:86:6/7',
    table:
      'Officer / Seat;Role Tier;Standing|Board Treasurer;approver;Conflict form signed|Board Chair;approver;Packet approved',
    cite: 'board:quorum-2026;governed_actions;Quorum rule;5 of 7 trustees',
    kind: 'board_packet',
    act: 'Record December Board Minutes Sign-off;Seals resolution log for FY2026 audit readiness.;Pending chair + treasurer;Sealed with audit digest',
  }),
  'foundation:rfp-list': m({
    stat: '$1.2M',
    unit: '2 open calls',
    pill: 'Accepting',
    tone: 'ok',
    summary: '2027 Community Resilience RFP ($25K to $100K) and Rapid Food Access Fund.',
    chart: 'meters',
    series: 'Community Resilience:75:$900K|Rapid Food Access:25:$300K',
    table:
      'RFP Title;Award Band;Status|2027 Community Resilience;$25K - $100K;Open · 14 invited|Rapid Food Access Winter;$15K - $50K;Reviewing · 6 rooms',
    cite: 'rfp:resilience-2027;foundation_grant_rfps;Eligibility;501(c)(3) + CA AB 488',
    kind: 'funder_request',
    act: 'Invite Grantee Room to 2027 Resilience Cycle;Issues bilateral workspace invite without requiring PDF re-entry.;14 invited nonprofits;15 invited · token hashed',
  }),
  'foundation:grantee-room': m({
    stat: '14',
    unit: 'grantee rooms',
    pill: 'Live read-only',
    tone: 'ok',
    summary: 'Live outcome assertions and restricted-fund spend shared by each grantee.',
    chart: 'donut',
    series: 'On track:11:11 orgs|Reporting due:3:3 orgs',
    table:
      'Grantee;Award;Live Assertion|Oak Street Community Services;$75,000;184 households/wk · AB 488|East Bay Youth Arts;$50,000;94 youth enrolled · Q3',
    cite: 'grantee:oak-street-q3;bilateral_workspace_grants;Scopes;org_record:read, grants:outcomes_read',
    kind: 'funder_request',
    act: 'Accept Q3 Grantee Outcome Assertion;Marks Oak Street Q3 milestone satisfied from cited workspace record.;Q3 report in review;Milestone verified · receipt issued',
  }),
  'corporate:csr-pool': m({
    stat: '$500K',
    unit: '1:1 match',
    pill: 'AB 488 gate',
    tone: 'ok',
    summary: '$312K deployed YTD · $2,000 cap per employee · processing fees covered.',
    chart: 'meters',
    series: 'Deployed YTD:62:$312K|Available pool:38:$188K',
    table:
      'Policy Rule;Setting;Enforcement|Annual CSR Pool;$500,000;corporate_csr_policies|CA AB 488 Good Standing;Required;Blocked if unverified',
    cite: 'policy:acme-csr-2026;corporate_csr_policies;Match ratio;1.00x up to $2,000/employee',
    kind: 'board_allocation',
    act: 'Confirm FY2026 2x Winter Food Bank Match Window;Updates match_ratio for verified food security shifts through Dec 31.;1.00x standard match;2.00x winter pantry match',
  }),
  'corporate:match-ledger': m({
    stat: '$2,500',
    unit: 'staged match',
    pill: 'Needs approval',
    tone: 'warn',
    summary: 'Saturday Food Pantry 15-person team grant + employee gift matches.',
    chart: 'bars',
    series: 'Oct:42:$42K|Nov:58:$58K|Dec:74:$74K',
    table:
      'Nonprofit;Trigger;Staged Match|Oak Street Community Services;15-spot team shift;$2,500 staged|East Bay Youth Arts;6 employee gifts;$1,850 verified',
    cite: 'hold:sat-pantry-15;team_volunteer_shift_holds;Standing;CA AB 488 verified · EIN 95-4812044',
    kind: 'volunteer_waiver',
    act: 'Approve 15-Spot Shift Hold + $2,500 Team Match;Executes approve_shift_and_match with SHA-256 receipt_digest.;Staged · 15 spots + $2,500;Approved · SHA-256 receipt stamped',
  }),
  'corporate:shift-holds': m({
    stat: '15 spots',
    unit: 'Sat 9:00 AM',
    pill: 'Atomic hold',
    tone: 'ok',
    summary: 'Oak Street Saturday Pantry · Web, Slack, and MCP holds stay in lockstep.',
    chart: 'sparkline',
    series: 'W1:8:8|W2:12:12|W3:15:15|W4:18:18',
    table:
      'Shift;Spots Held;Source|Oak Street Saturday Pantry;15 spots;Slack + Web|Harbor Warm Meal Prep;10 spots;MCP agent staged',
    cite: 'hold:sat-pantry-15;team_volunteer_shift_holds;Hold window;Atomic bilateral reservation',
    kind: 'volunteer_waiver',
    act: 'Confirm Final Roster for Saturday Pantry Shift;Locks 15 volunteer seats and notifies Oak Street coordinator.;15 spots held (provisional);15 spots confirmed + waivers queued',
  }),
  'donor:my-gifts': m({
    stat: '$4,800',
    unit: '100% receipted',
    pill: 'Tax ready',
    tone: 'ok',
    summary: 'Consolidated 2026 charitable receipts across 3 California nonprofits.',
    chart: 'donut',
    series: 'Oak Street:2400:$2.4K|Youth Arts:1500:$1.5K|Harbor:900:$900',
    table:
      'Nonprofit;2026 Total;Receipt|Oak Street Community Services;$2,400;IRS 501(c)(3) receipted|East Bay Youth Arts;$1,500;IRS 501(c)(3) receipted',
    cite: 'donation:gift-2026-118;donations;Deductible status;No goods or services exchanged',
    kind: 'tax_receipt',
    act: 'Export Consolidated 2026 Tax Summary Packet;Bundles verified 501(c)(3) acknowledgment letters with citation IDs.;3 individual gift receipts;1 consolidated 2026 tax packet',
  }),
  'donor:my-hours': m({
    stat: '28 hrs',
    unit: 'verified 2026',
    pill: 'Coordinator signed',
    tone: 'ok',
    summary: '12 hrs Oak Street Pantry + 16 hrs Youth Tutoring eligible for employer match.',
    chart: 'bars',
    series: 'Sep:6:6h|Oct:10:10h|Nov:12:12h',
    table:
      'Program;Hours;Verification|Saturday Food Pantry;12.0 hrs;Signed by Oak Street|After-School Reading;16.0 hrs;Signed by Youth Arts',
    cite: 'hours:vol-oak-028;volunteer_hours;Verified total;28.0 hours across 2 nonprofits',
    kind: 'volunteer_waiver',
    act: 'Submit Employer Volunteer Grant Claim (28 hrs);Shares verified hour attestation with corporate CSR clearinghouse.;28 hrs verified locally;Employer grant claim submitted',
  }),
  'beneficiary:pass-balance': m({
    stat: '$150.00',
    unit: 'active pass',
    pill: 'Zero PII',
    tone: 'ok',
    summary: 'Approved for Grocery, Transit, and Utility merchants. Zero personal address stored.',
    chart: 'meters',
    series: 'Grocery allowance:67:$100|Regional transit:33:$50',
    table:
      'MCC Category;Available;Privacy Rule|Grocery & Fresh Food;$100.00;Zero PII · category only|Regional Transit;$50.00;Zero PII · category only',
    cite: 'pass:allowance-4821;beneficiary_pass_allowances;PII stored;None (zero_pii_attestation = true)',
    kind: 'program_intake',
    act: 'Verify Merchant Category Eligibility Check;Runs simulate_pass_mcc_check with zero PII payload.;Merchant check: Grocery #5411;Authorized · $150.00 balance intact',
  }),
};

const SHARED_CARD_METRICS: Readonly<Record<string, ShowcaseCardMetric>> = {
  'needs-you': ROLE_CARD_METRICS['corporate:match-ledger'],
  connections: m({
    stat: '3 orgs',
    unit: 'bilateral grants',
    pill: 'Scoped RLS',
    tone: 'ok',
    summary: 'Active bilateral workspace grants with instant revocation and scoped visibility.',
    chart: 'sparkline',
    series: 'Q1:1:1 org|Q2:2:2 orgs|Q3:3:3 orgs',
    table:
      'Partner Nonprofit;Granted Scope;Standing|Oak Street Community Services;Scoped bilateral room;Active · AB 488|East Bay Youth Arts;Outcome assertions read;Active · Verified',
    cite: 'grant:bilateral-001;bilateral_workspace_grants;RLS policy;Active members on both sides',
    kind: 'funder_request',
    act: 'Verify Bilateral Scope Attestation;Confirms least-privilege RLS grant boundaries on bilateral_workspace_grants.;Active bilateral grant;Re-attested for Q4',
  }),
  'custom-workspaces': m({
    stat: '3 rooms',
    unit: 'Describe + CSV',
    pill: 'Scope-safe',
    tone: 'ok',
    summary: 'Custom workspaces built from plain English or CSV Store imports.',
    chart: 'bars',
    series: 'Describe:2:2|CSV Store:1:1',
    table:
      'Workspace;Source Mode;Scope|Q4 Priority Tracker;describe;stakeholder_custom_workspaces|Imported Partner Sheet;csv;stakeholder_store_rows',
    cite: 'workspace:custom-01;stakeholder_custom_workspaces;Scope key;workspace_scope_id (null-safe)',
    kind: 'program_intake',
    act: 'Confirm Custom Workspace Card Schema;Persists schema_columns to stakeholder_custom_workspaces.;Draft schema preview;Saved to workspace rail',
  }),
  people: m({
    stat: '4 seats',
    unit: 'multi-hat',
    pill: 'Role-tiered',
    tone: 'ok',
    summary: 'Owner, approver, member, and observer seats on principal_memberships.',
    chart: 'meters',
    series: 'Approvers:50:2 seats|Members:50:2 seats',
    table:
      'Member;Role Tier;Default Hat|Primary Account Lead;owner;Active default|Co-Reviewer Seat;approver;Active',
    cite: 'member:seat-01;principal_memberships;Multi-hat;1 login switches across principals',
    kind: 'board_packet',
    act: 'Issue Scoped Co-Reviewer Invite Link;Generates SHA-256 token_hash on stakeholder_invite_links.;2 active seats;2 active + 1 hashed invite link',
  }),
};

export function lookupShowcaseMetric(
  role: NonDefaultStakeholderKind,
  cardKey: string,
): ShowcaseCardMetric {
  return (
    ROLE_CARD_METRICS[`${role}:${cardKey}`] ??
    SHARED_CARD_METRICS[cardKey] ??
    SHARED_CARD_METRICS['custom-workspaces']
  );
}
