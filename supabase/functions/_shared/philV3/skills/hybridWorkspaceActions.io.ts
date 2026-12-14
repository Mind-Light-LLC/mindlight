/**
 * Hybrid deterministic + indeterministic workspace action engine for Phil turns
 * (Edge / Deno runtime). Pure: NO I/O, NO provider, NO DB, NO `any`, no em dashes.
 *
 * Layer 1 (deterministic): state-aware eligibility across workspace triggers,
 * suppressing `open_integration_connect` for already-connected providers and
 * swapping to a `stage_standing_task` watcher or `navigate_mode`.
 * Layer 2 (indeterministic): contextual noun-tailored labels rotated via a
 * deterministic-seed hash while filtering out `priorActionLabels`.
 */

import { resolveConnectorCatalogEntry } from '../agent/connectorSetupCatalog.ts';
import { shouldSkipWorkspacePrefetch } from '../agent/grounding.io.ts';
import { routeTurnToPillar } from '../agent/pillarRouter.ts';
import type { PhilV3Citation } from '../citation.ts';
// prettier-ignore
import type { PhilV3BlockAccent, PhilV3RecordConsulted, PhilV3WorkspaceAction, PhilV3WorkspaceActionKind } from '../envelope.ts';
import { inferBlockAccent } from './assistBlocks.io.ts';

export const MAX_WORKSPACE_ACTIONS = 3;
export const MAX_WORKSPACE_ACTION_LABEL_CHARS = 64;

type WorkspaceScope = NonNullable<PhilV3WorkspaceAction['scope']>;
type ActionBase = Omit<PhilV3WorkspaceAction, 'label'>;

export interface HybridWorkspaceActionsInput {
  readonly question?: string;
  readonly answerText?: string;
  readonly accent?: PhilV3BlockAccent;
  readonly citations?: readonly PhilV3Citation[];
  readonly recordsConsulted?: readonly PhilV3RecordConsulted[] | null;
  readonly hasStagedDraft?: boolean;
  readonly hasClarifyQuestions?: boolean;
  readonly connectedProviders?: readonly string[];
  readonly priorActionLabels?: readonly string[];
  readonly seed?: string | number;
}

// prettier-ignore
interface CandidateSpec { readonly id: string; readonly kind: PhilV3WorkspaceActionKind; readonly tier: 0 | 1 | 2; readonly variants: readonly string[]; readonly base: ActionBase }
// prettier-ignore
interface DocumentCue { readonly scope: WorkspaceScope; readonly docNoun: string | null; readonly accept: string }
// prettier-ignore
const cSpec = (id: string, tier: 0 | 1 | 2, variants: readonly string[], base: ActionBase): CandidateSpec => ({ id, kind: base.kind, tier, variants, base });

// prettier-ignore
const DOC_OR_DRIVE_TURN_RE = /\b(?:upload|uploads|uploading|drop|attach|ingest|(?<!on\s)file|files|document|documents|docs|pdf|pdfs|csv|csvs|xlsx|spreadsheet|spreadsheets|workbook|nofo|nofos|rfp|rfps|rfa|bylaws|receipts|invoices|bank\s+statements?|award\s+letters?|form\s*990|990(?:-pf)?|w-?9s?|google\s*drive|gdrive|googledrive|outlook|onedrive|one\s+drive|share\s*point|microsoft\s*365|m365|office\s*365|dropbox|box\.com)\b/i;
// prettier-ignore
const TEAM_INVITE_RE = /\b(?:invite|teammate|team\s+member|colleague|board\s+member|treasurer|approver|approvers|reviewer|staff\s+seat|permissions?)\b/i;
const EVENT_RE = /\b(?:event|events|gala|workshop|clinic|rsvp|benefit\s+dinner|volunteer\s+day)\b/i;
const EXPORT_BOOST_RE = /\b(?:export|download|docx|word\s+doc|board\s+pack(?:et|age)|csv)\b/i;
// prettier-ignore
const WATCH_BOOST_RE = /\b(?:watch|watcher|monitor|standing|weekly|daily|always[\s-]on|alert|auto[\s-]?(?:file|ingest|scan))\b/i;

export function hashWorkspaceActionSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) h = Math.imul(h ^ input.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function boundWorkspaceActionLabel(raw: string): string {
  const clean = raw
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= MAX_WORKSPACE_ACTION_LABEL_CHARS) return clean;
  const sliced = clean.slice(0, MAX_WORKSPACE_ACTION_LABEL_CHARS);
  const sp = sliced.lastIndexOf(' ');
  return (sp >= 24 ? sliced.slice(0, sp) : sliced).trim();
}

// prettier-ignore
function pickFreshLabel(variants: readonly string[], priorSet: ReadonlySet<string>, seedKey: string): string {
  const bounded = variants.map(boundWorkspaceActionLabel).filter((v) => v.length > 0);
  if (bounded.length === 0) return 'Open workspace action';
  const fresh = bounded.filter((v) => !priorSet.has(v.toLowerCase()));
  const pool = fresh.length > 0 ? fresh : bounded;
  return pool[hashWorkspaceActionSeed(seedKey) % pool.length];
}

function connectedProviderSet(rawList?: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const raw of rawList ?? []) {
    const t = raw.trim().toLowerCase();
    if (!t) continue;
    out
      .add(t)
      .add(t.replace(/[^a-z0-9]/g, ''))
      .add(resolveConnectorCatalogEntry(t).providerKey);
  }
  return out;
}

// prettier-ignore
function inferQuestionAccent(q?: string): PhilV3BlockAccent | undefined {
  if (!q || !q.trim()) return undefined;
  const d = routeTurnToPillar({ question: q });
  if (d.source === 'deterministic') {
    if (d.primaryPillar === 'finance') return 'financials';
    if (d.primaryPillar === 'grants') return 'grants';
    if (d.primaryPillar === 'donors' || d.primaryPillar === 'campaigns') return 'donors';
    if (d.primaryPillar === 'programs' || d.primaryPillar === 'events') return 'programs';
  }
  if (/\b(?:grant|grants|nofo|rfp|loi|funder|foundation|submittable)\b/i.test(q)) return 'grants';
  if (/\b(?:burn|budget|expense|receipts?|quickbooks|plaid|990|cash|ledger|audit)\b/i.test(q)) return 'financials';
  if (/\b(?:donor|donors|gift|gifts|donation|campaign|stewardship|lapsed|bloomerang|salesforce|stripe)\b/i.test(q)) return 'donors';
  return /\b(?:program|programs|cohort|outcomes?|participants?)\b/i.test(q) ? 'programs' : undefined;
}

// prettier-ignore
const DOC_NOUN_RULES: ReadonlyArray<readonly [RegExp, WorkspaceScope, string, string]> = [
  [/\bnofos?\b/i, 'grants', 'NOFO PDF', '.pdf,.docx,.doc'],
  [/\brfps?\b|\brfas?\b/i, 'grants', 'RFP PDF', '.pdf,.docx,.doc'],
  [/\baward\s+letters?\b|\bgrant\s+agreements?\b/i, 'grants', 'award letter', '.pdf,.docx,.doc'],
  [/\bform\s*990(?:-pf)?\b|\b990(?:-pf)?\b/i, 'financials', 'Form 990', '.pdf,.csv,.xlsx'],
  [/\breceipts?\b/i, 'financials', 'receipts', '.pdf,.png,.jpg,.csv'],
  [/\binvoices?\b/i, 'financials', 'invoices', '.pdf,.png,.jpg,.csv'],
  [/\bbank\s+statements?\b/i, 'financials', 'bank statement', '.pdf,.csv,.xlsx'],
  [/\baudit(?:ed\s+financials?)?\b/i, 'financials', 'audit PDF', '.pdf,.xlsx'],
  [/\bw-?9s?\b/i, 'financials', 'W-9 forms', '.pdf,.png,.jpg'],
  [/\b(?:donor|gift|donation|constituent)s?\s+(?:csv|sheet|xlsx|export|list|history)\b/i, 'donors', 'donor CSV', '.csv,.xlsx,.xls'],
  [/\bbylaws?\b/i, 'knowledge', 'bylaws PDF', '.pdf,.docx,.doc'],
  [/\bboard\s+(?:packets?|minutes|decks?)\b/i, 'knowledge', 'board packet', '.pdf,.docx,.doc'],
  [/\b(?:policies|policy|handbook|strategic\s+plan)\b/i, 'knowledge', 'policy doc', '.pdf,.docx,.doc'],
];

// prettier-ignore
function resolveDocumentCue(q: string, ans: string, accent?: PhilV3BlockAccent): DocumentCue {
  const probe = `${q} ${ans.slice(0, 220)}`;
  for (const [re, scope, docNoun, accept] of DOC_NOUN_RULES) {
    if (re.test(q) || (DOC_OR_DRIVE_TURN_RE.test(q) && re.test(probe))) return { scope, docNoun, accept };
  }
  if (/\b(?:donor|gift|donation|constituent)s?\b/i.test(q)) return { scope: 'donors', docNoun: /\bcsv\b/i.test(q) ? 'donor CSV' : null, accept: '.csv,.xlsx,.xls' };
  if (/\b(?:grant|funder|proposal|loi|application|award)s?\b/i.test(q) || accent === 'grants') return { scope: 'grants', docNoun: null, accept: '.pdf,.docx,.doc,.csv,.xlsx' };
  if (/\b(?:statement|ledger|expense|tax|financial|budget)s?\b/i.test(q) || accent === 'financials') return { scope: 'financials', docNoun: null, accept: '.pdf,.csv,.xlsx,.xls,.png,.jpg' };
  if (/\b(?:board|governance|minutes|compliance)\b/i.test(q)) return { scope: 'knowledge', docNoun: null, accept: '.pdf,.docx,.doc,.txt' };
  if (accent === 'donors') return { scope: 'donors', docNoun: null, accept: '.csv,.xlsx,.xls' };
  return { scope: 'general', docNoun: /\bcsv\b/i.test(q) ? 'CSV file' : null, accept: '.pdf,.csv,.xlsx,.docx,.png,.jpg' };
}

function extractNamedEntity(q: string, ans: string): string | null {
  const m = `${q} ${ans.slice(0, 220)}`.match(
    /\b([A-Z][A-Za-z0-9&'-]*(?:\s+[A-Z][A-Za-z0-9&'-]*){0,2}\s+(?:Foundation|Trust|Endowment))\b/,
  );
  if (m?.[1] && m[1].length <= 24 && !/^(?:Operating|General|Restricted)\b/i.test(m[1]))
    return m[1].trim();
  return q.match(/"([A-Za-z0-9][A-Za-z0-9 &'-]{2,20})"/)?.[1]?.trim() ?? null;
}

// prettier-ignore
const COPY = {
  upload: {
    grants: ['Drop NOFO PDF for eligibility check', 'Upload grant RFP or award PDF', 'Attach funder guidelines PDF', 'Drop grant documents here'],
    financials: ['Upload receipts, statement, or 990', 'Drop bank statement or invoices', 'Attach Form 990 or receipt PDFs', 'Upload financial docs now'],
    donors: ['Import donor & gift history CSV', 'Drop CRM donor export CSV here', 'Upload constituent gift sheet', 'Attach donor CSV file'],
    knowledge: ['Upload bylaws or board docs', 'Drop governance or policy PDFs', 'Attach board minutes or bylaws', 'Upload org knowledge files'],
    general: ['Upload a document now', 'Drop PDFs, CSVs, or docs here', 'Select files for Phil to index', 'Attach workspace documents'],
  },
  connect: {
    googledrive: ['Connect Google Drive so I can take over', 'Grant Google Drive access for auto-ingest', 'Link Google Drive folders to workspace', 'Connect Google Drive and let me file docs'],
    outlook: ['Connect Outlook & OneDrive so I can take over', 'Grant Outlook Drive access for auto-filing', 'Link Microsoft 365 & OneDrive folders', 'Connect Outlook & OneDrive to workspace'],
    sharepoint: ['Connect SharePoint document library', 'Grant SharePoint access for auto-ingest', 'Link SharePoint team folders', 'Connect SharePoint sites to workspace'],
    plaid: ['Connect bank feed via Plaid', 'Link checking account for live burn', 'Connect Plaid so I can watch cash flow', 'Link bank account via Plaid'],
    quickbooks: ['Connect QuickBooks Online ledger', 'Mirror QuickBooks so I can track spend', 'Link QuickBooks for live fund balances', 'Connect QuickBooks books'],
    stripe: ['Connect Stripe for live gift sync', 'Link Stripe payouts & online gifts', 'Connect Stripe so I can log donations', 'Sync Stripe giving automatically'],
    salesforce: ['Connect Salesforce NPSP donor records', 'Port Salesforce donor history', 'Link Salesforce CRM to workspace', 'Connect Salesforce constituents'],
    bloomerang: ['Connect Bloomerang donor records', 'Port Bloomerang gifts & constituents', 'Link Bloomerang CRM to workspace', 'Connect Bloomerang giving'],
  } as Readonly<Record<string, readonly string[]>>,
  navFallback: {
    grants: ['grants:library', ['Open Grant Library & files', 'Browse indexed grant documents', 'Go to Grant Library']],
    financials: ['financials:transactions', ['Open Transactions & receipts', 'Review financial ledger', 'Go to Transactions']],
    donors: ['donors:directory', ['Open Donor Directory', 'Browse constituent records', 'Go to Donors workspace']],
    knowledge: ['settings:integrations', ['Review connected file sources', 'Open Workspace Integrations', 'Check synced folders']],
    general: ['settings:integrations', ['Review connected file sources', 'Open Workspace Integrations', 'Check synced folders']],
  } as Readonly<Record<WorkspaceScope, readonly [string, readonly string[]]>>,
  gDriveWatch: ['Watch Google Drive folder for new docs', 'Auto-ingest new Google Drive files', 'Monitor Google Drive folder daily', 'Stage Google Drive document watch'],
  msWatch: ['Auto-file Outlook attachments & notices', 'Watch OneDrive & Outlook for new docs', 'Monitor Outlook inbox for grant notices', 'Stage Outlook attachment auto-filer'],
  teamInvite: ['Invite a teammate or approver', 'Add board member or reviewer', 'Send workspace team invite', 'Invite named human approver'],
  grantCreate: ['Start a new grant application', 'Track a new grant in pipeline', 'Log an upcoming grant opportunity', 'Open grant intake flow'],
  grantObWatch: ['Stage 14-day obligation deadline watch', 'Watch upcoming grant report deadlines', 'Alert 14 days before funder reports', 'Monitor grant compliance deadlines'],
  grantScanWatch: ['Stage weekly live grant scan', 'Watch for matching grants weekly', 'Auto-scan new funder RFPs weekly', 'Set up weekly grant prospect watch'],
  grantSpendCsv: ['Export grant spend & drawdown CSV', 'Download restricted grant spend CSV', 'Export award utilization sheet', 'Generate grant drawdown CSV'],
  grantLoiDocx: ['Export LOI draft as Word (.docx)', 'Download editable LOI (.docx)', 'Export grant inquiry document', 'Save formatted LOI (.docx)'],
  grantNav: ['Open Grant Pipeline board', 'Go to Grants & Applications', 'View full grant calendar', 'Open Applications workspace'],
  finWatch: ['Watch weekly burn & uncoded expenses', 'Stage weekly cash & expense monitor', 'Flag uncoded transactions weekly', 'Monitor monthly burn & runway'],
  finBoardExp: ['Export board financial package', 'Download fiduciary board packet', 'Generate board finance summary', 'Export cash & fund board report'],
  finTxNav: ['Open Transactions ledger', 'Review recent transactions', 'Go to Transactions & Spend', 'Inspect uncoded expenses'],
  finFundNav: ['Open Funds & Restrictions', 'Inspect restricted fund balances', 'Go to Funds overview', 'Review active fund balances'],
  donorCampaign: ['Launch a fundraising campaign', 'Create a new giving campaign', 'Start a donor appeal flow', 'Set up a giving campaign'],
  donorWatch: ['Watch for unthanked gifts daily', 'Stage thank-you stewardship watch', 'Alert when gifts need thank-yous', 'Monitor unthanked gifts & lapses'],
  donorNav: ['Open Donor Directory', 'Browse constituents & giving', 'Go to Donors workspace', 'View donor segments'],
  eventCreate: ['Create a new workspace event', 'Set up event & RSVP flow', 'Start a clinic or gala event', 'Open new event builder'],
  progCreate: ['Set up a new program cohort', 'Create a mission program', 'Add an active program to record', 'Open program creation flow'],
  orgRecordExp: ['Export full organization record', 'Download governed org export', 'Export verified org data package', 'Save organization record archive'],
  boardBriefExp: ['Export board briefing package', 'Download board-ready summary', 'Generate board meeting packet', 'Export executive board report'],
  weeklyBriefWatch: ['Stage weekly Monday workspace brief', 'Schedule weekly cash & grants digest', 'Set up standing weekly exec brief', 'Turn on weekly workspace watch'],
} as const;

// prettier-ignore
const uploadVariantsFor = (cue: DocumentCue): readonly string[] =>
  cue.docNoun ? [`Drop ${cue.docNoun} here`, `Upload ${cue.docNoun} for Phil to read`, `Attach ${cue.docNoun} directly now`, `Select ${cue.docNoun} from device`] : COPY.upload[cue.scope];

// prettier-ignore
function buildDocumentAndDriveActions(q: string, cue: DocumentCue, connected: ReadonlySet<string>, priorSet: ReadonlySet<string>, seedKey: string): readonly PhilV3WorkspaceAction[] {
  const upload: PhilV3WorkspaceAction = { kind: 'open_file_upload', label: pickFreshLabel(uploadVariantsFor(cue), priorSet, `${seedKey}:doc:up`), scope: cue.scope, accept: cue.accept, ...(cue.docNoun ? { prefill: { documentHint: cue.docNoun } } : {}) };
  const msKey = /\bshare\s*point\b/i.test(q) ? 'sharepoint' : 'outlook';
  const gConn = connected.has('googledrive');
  const msConn = connected.has(msKey) || (msKey === 'outlook' && connected.has('sharepoint'));
  const [navMode, navVars] = COPY.navFallback[cue.scope];
  const navSlot = (tag: string): PhilV3WorkspaceAction => ({ kind: 'navigate_mode', modeKey: navMode, scope: cue.scope, label: pickFreshLabel(navVars, priorSet, `${seedKey}:${tag}`) });
  const gSlot = (usedWatch: boolean): PhilV3WorkspaceAction =>
    !gConn ? { kind: 'open_integration_connect', provider: 'googledrive', scope: cue.scope, label: pickFreshLabel(COPY.connect.googledrive, priorSet, `${seedKey}:gd`) }
    : usedWatch ? navSlot('gnav')
    : { kind: 'stage_standing_task', scope: cue.scope, prompt: 'Stage a standing watch on our connected Google Drive folder to auto-index new documents', prefill: { provider: 'googledrive', watchKind: 'drive_folder_ingest', cadence: 'daily' }, label: pickFreshLabel(COPY.gDriveWatch, priorSet, `${seedKey}:gdw`) };
  const msSlot = (usedWatch: boolean): PhilV3WorkspaceAction =>
    !msConn ? { kind: 'open_integration_connect', provider: msKey, scope: cue.scope, label: pickFreshLabel(COPY.connect[msKey], priorSet, `${seedKey}:ms`) }
    : usedWatch ? navSlot('msnav')
    : { kind: 'stage_standing_task', scope: cue.scope, prompt: 'Stage a standing watch on Outlook and OneDrive to auto-file incoming attachments and grant notices', prefill: { provider: msKey, watchKind: 'outlook_attachment_ingest', cadence: 'daily' }, label: pickFreshLabel(COPY.msWatch, priorSet, `${seedKey}:msw`) };
  const msFirst = /\b(?:outlook|onedrive|one\s+drive|share\s*point|microsoft\s*365|m365)\b/i.test(q) && !/\b(?:google\s*drive|gdrive|googledrive)\b/i.test(q);
  const s2 = msFirst ? msSlot(false) : gSlot(false);
  return [upload, s2, msFirst ? gSlot(s2.kind === 'stage_standing_task') : msSlot(s2.kind === 'stage_standing_task')];
}

// prettier-ignore
function pickDisconnectedProvider(candidates: readonly string[], connected: ReadonlySet<string>, q: string, seedKey: string): string | null {
  const open = candidates.filter((k) => !connected.has(k));
  return open.length === 0 ? null : (open.find((k) => q.toLowerCase().includes(k)) ?? open[hashWorkspaceActionSeed(`${seedKey}:prov`) % open.length]);
}

// prettier-ignore
function buildDomainCandidates(accent: PhilV3BlockAccent | undefined, q: string, ans: string, cue: DocumentCue, entity: string | null, consulted: ReadonlySet<string>, connected: ReadonlySet<string>, hasStagedDraft: boolean, seedKey: string): CandidateSpec[] {
  const combined = `${q} ${ans.slice(0, 220)}`;
  const specs: CandidateSpec[] = [];
  const tier = (boost: boolean, tools?: readonly string[]): 0 | 1 | 2 => (boost ? 0 : tools?.some((t) => consulted.has(t)) ? 2 : 1);
  if (TEAM_INVITE_RE.test(combined)) specs.push(cSpec('team_invite', 0, COPY.teamInvite, { kind: 'open_team_invite', scope: 'general', prefill: { roleHint: 'approver' } }));

  if (accent === 'grants') {
    const isSpend = /\b(?:spend|drawdown|allocation|budget|utilization)\b/i.test(combined);
    const isOb = /\b(?:obligation|report|reporting|award|deadline|compliance)\b/i.test(combined);
    const createVars = entity ? [`Track ${entity} grant`, `Start ${entity} application`, ...COPY.grantCreate] : COPY.grantCreate;
    specs.push(
      cSpec('g_up', tier(Boolean(cue.docNoun), ['search_org_knowledge', 'open_passage']), uploadVariantsFor({ ...cue, scope: 'grants' }), { kind: 'open_file_upload', scope: 'grants', accept: '.pdf,.docx,.doc,.csv,.xlsx' }),
      cSpec('g_new', tier(/\b(?:new|track|start|add|pipeline)\b/i.test(q)), createVars, { kind: 'open_creation_flow', entityKind: 'grant', scope: 'grants', ...(entity ? { prefill: { titleHint: entity } } : {}) }),
      cSpec('g_watch', tier(WATCH_BOOST_RE.test(q) || isOb, ['list_active_monitors', 'stage_monitor_commit']), isOb ? COPY.grantObWatch : COPY.grantScanWatch, { kind: 'stage_standing_task', scope: 'grants', prompt: isOb ? 'Stage a 14-day grant reporting and obligation deadline watcher' : 'Stage a weekly live grant scan matching our mission and active programs', prefill: { watchKind: isOb ? 'grant_obligation_14d' : 'weekly_grant_scan', cadence: isOb ? 'daily' : 'weekly' } }),
      cSpec('g_exp', tier(hasStagedDraft || EXPORT_BOOST_RE.test(q)), isSpend ? COPY.grantSpendCsv : COPY.grantLoiDocx, { kind: 'trigger_export', exportKind: isSpend ? 'grant_spend_csv' : 'loi_docx', scope: 'grants' }),
      cSpec('g_nav', tier(false, ['list_grant_applications']), COPY.grantNav, { kind: 'navigate_mode', modeKey: 'grants:applications', scope: 'grants' }),
    );
    return specs;
  }
  if (accent === 'financials') {
    const prov = /\b(?:quickbooks|qbo|books|accounting)\b/i.test(combined) && !connected.has('quickbooks') ? 'quickbooks' : pickDisconnectedProvider(['plaid', 'quickbooks'], connected, q, seedKey);
    const isGrant = /\b(?:grant|restricted|allocation|drawdown)\b/i.test(combined);
    const navMode = consulted.has('list_funds') ? 'financials:transactions' : 'financials:funds';
    specs.push(cSpec('f_up', tier(Boolean(cue.docNoun), ['search_org_knowledge']), uploadVariantsFor({ ...cue, scope: 'financials' }), { kind: 'open_file_upload', scope: 'financials', accept: '.pdf,.csv,.xlsx,.xls,.png,.jpg' }));
    if (prov) specs.push(cSpec(`f_conn_${prov}`, tier(/\b(?:connect|sync|bank|plaid|quickbooks|qbo)\b/i.test(q)), COPY.connect[prov], { kind: 'open_integration_connect', provider: prov, scope: 'financials' }));
    specs.push(
      cSpec('f_watch', tier(WATCH_BOOST_RE.test(q) || !prov, ['list_active_monitors']), COPY.finWatch, { kind: 'stage_standing_task', scope: 'financials', prompt: 'Stage a weekly burn rate and uncoded-expense monitor', prefill: { watchKind: 'burn_and_uncoded_expenses', cadence: 'weekly' } }),
      cSpec('f_exp', tier(hasStagedDraft || EXPORT_BOOST_RE.test(q)), isGrant ? COPY.grantSpendCsv : COPY.finBoardExp, { kind: 'trigger_export', exportKind: isGrant ? 'grant_spend_csv' : 'board_package', scope: 'financials' }),
      cSpec('f_nav', tier(!prov, [navMode === 'financials:funds' ? 'list_funds' : 'list_recent_transactions']), navMode === 'financials:transactions' ? COPY.finTxNav : COPY.finFundNav, { kind: 'navigate_mode', modeKey: navMode, scope: 'financials' }),
    );
    return specs;
  }
  if (accent === 'donors') {
    const prov = pickDisconnectedProvider(['stripe', 'salesforce', 'bloomerang'], connected, q, seedKey);
    specs.push(
      cSpec('d_up', tier(Boolean(cue.docNoun)), uploadVariantsFor({ ...cue, scope: 'donors' }), { kind: 'open_file_upload', scope: 'donors', accept: '.csv,.xlsx,.xls' }),
      cSpec('d_camp', tier(/\b(?:campaign|appeal|fundraiser|launch)\b/i.test(q), ['list_active_campaigns']), COPY.donorCampaign, { kind: 'open_creation_flow', entityKind: 'campaign', scope: 'donors' }),
    );
    if (prov) specs.push(cSpec(`d_conn_${prov}`, tier(/\b(?:connect|sync|crm|stripe|salesforce|bloomerang)\b/i.test(q)), COPY.connect[prov], { kind: 'open_integration_connect', provider: prov, scope: 'donors' }));
    specs.push(
      cSpec('d_watch', tier(WATCH_BOOST_RE.test(q) || !prov, ['list_unthanked_gifts']), COPY.donorWatch, { kind: 'stage_standing_task', scope: 'donors', prompt: 'Stage a standing unthanked-gift and donor stewardship watcher', prefill: { watchKind: 'unthanked_gifts_stewardship', cadence: 'daily' } }),
      cSpec('d_nav', tier(!prov, ['list_top_donors', 'get_giving_summary']), COPY.donorNav, { kind: 'navigate_mode', modeKey: 'donors:directory', scope: 'donors' }),
    );
    return specs;
  }
  const entityKind = EVENT_RE.test(combined) ? 'event' : 'program';
  const cloudProv = pickDisconnectedProvider(['googledrive', 'outlook'], connected, q, seedKey);
  const expKind = /\bboard\b/i.test(combined) ? 'board_package' : 'org_record';
  specs.push(
    cSpec(`w_new_${entityKind}`, tier(EVENT_RE.test(q) || /\b(?:new|set\s+up|launch)\b/i.test(q), ['list_active_programs', 'list_recent_events']), entityKind === 'event' ? COPY.eventCreate : COPY.progCreate, { kind: 'open_creation_flow', entityKind, scope: 'general' }),
    cSpec('w_up', tier(Boolean(cue.docNoun)), uploadVariantsFor(cue), { kind: 'open_file_upload', scope: cue.scope, accept: cue.accept }),
  );
  if (cloudProv) specs.push(cSpec(`w_conn_${cloudProv}`, 1, COPY.connect[cloudProv], { kind: 'open_integration_connect', provider: cloudProv, scope: 'general' }));
  if (!TEAM_INVITE_RE.test(combined)) specs.push(cSpec('w_team', 1, COPY.teamInvite, { kind: 'open_team_invite', scope: 'general' }));
  specs.push(
    cSpec('w_exp', tier(hasStagedDraft || EXPORT_BOOST_RE.test(q)), expKind === 'board_package' ? COPY.boardBriefExp : COPY.orgRecordExp, { kind: 'trigger_export', exportKind: expKind, scope: 'general' }),
    cSpec('w_watch', tier(WATCH_BOOST_RE.test(q) || !cloudProv), COPY.weeklyBriefWatch, { kind: 'stage_standing_task', scope: 'general', prompt: 'Stage a standing weekly workspace brief covering grants, cash, and open approvals', prefill: { watchKind: 'weekly_workspace_brief', cadence: 'weekly' } }),
  );
  return specs;
}

// prettier-ignore
export function buildHybridWorkspaceActions(input: HybridWorkspaceActionsInput): readonly PhilV3WorkspaceAction[] {
  if (input.hasClarifyQuestions) return [];
  const question = (input.question ?? '').trim();
  if (shouldSkipWorkspacePrefetch(question)) return [];
  const answerText = (input.answerText ?? '').trim();
  const accent = input.accent ?? inferBlockAccent(input.citations, input.recordsConsulted) ?? inferQuestionAccent(question);
  const connected = connectedProviderSet(input.connectedProviders);
  const consulted = new Set((input.recordsConsulted ?? []).filter((r) => r.records > 0 && r.tool.trim()).map((r) => r.tool.trim().toLowerCase()));
  const priorSet = new Set((input.priorActionLabels ?? []).map((l) => boundWorkspaceActionLabel(l).toLowerCase()).filter(Boolean));
  const seedKey = input.seed !== undefined ? String(input.seed) : `${accent ?? 'workspace'}:${question}:${answerText.slice(0, 96)}`;
  const cue = resolveDocumentCue(question, answerText, accent);
  if (DOC_OR_DRIVE_TURN_RE.test(question)) {
    return buildDocumentAndDriveActions(question, cue, connected, priorSet, seedKey).slice(0, MAX_WORKSPACE_ACTIONS);
  }
  const ranked = buildDomainCandidates(accent, question, answerText, cue, extractNamedEntity(question, answerText), consulted, connected, input.hasStagedDraft === true, seedKey)
    .sort((a, b) => (a.tier !== b.tier ? a.tier - b.tier : hashWorkspaceActionSeed(`${seedKey}:ord:${a.id}`) - hashWorkspaceActionSeed(`${seedKey}:ord:${b.id}`)));
  const out: PhilV3WorkspaceAction[] = [];
  const seenKinds = new Set<PhilV3WorkspaceActionKind>();
  for (const spec of ranked) {
    if (seenKinds.has(spec.kind)) continue;
    seenKinds.add(spec.kind);
    out.push({ ...spec.base, label: pickFreshLabel(spec.variants, priorSet, `${seedKey}:lbl:${spec.id}`) });
    if (out.length >= MAX_WORKSPACE_ACTIONS) break;
  }
  return out;
}

// prettier-ignore
export function extractTurnActionState(args: { connectorStatusText?: string; retrieved?: ReadonlyArray<{ label?: string; snippet: string }>; extra?: Record<string, unknown>; runId?: string | null; sessionToken?: string; historyCount?: number; question: string }): { connectedProviders: readonly string[]; priorActionLabels: readonly string[]; seed: string } {
  const providers = new Set<string>();
  for (const p of Array.isArray(args.extra?.connectedProviders) ? args.extra.connectedProviders : []) if (typeof p === 'string' && p.trim()) providers.add(p.trim());
  for (const m of (args.connectorStatusText ?? '').matchAll(/^-\s*([a-z0-9_-]+):\s*status=[^\n]*\(connected\)/gim)) if (m[1]) providers.add(m[1]);
  for (const src of args.retrieved ?? []) {
    if ((src.label === 'connect_integration' || src.label === 'get_integration_status') && /\bconnected:\s*(?:yes|true)\b/i.test(src.snippet)) {
      const key = src.snippet.match(/\bproviderKey:\s*([a-z0-9_-]+)/i)?.[1];
      if (key) providers.add(key);
    }
  }
  const priorActionLabels = Array.isArray(args.extra?.priorActionLabels) ? args.extra.priorActionLabels.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : [];
  const rawSeed = args.extra?.actionSeed;
  const seed = typeof rawSeed === 'string' || typeof rawSeed === 'number' ? String(rawSeed) : `${args.runId ?? args.sessionToken ?? 'turn'}:${args.historyCount ?? 0}:${args.question}`;
  return { connectedProviders: [...providers], priorActionLabels, seed };
}
