export type DocsSectionTabId = 'get-started' | 'use-cases' | 'your-own-ai' | 'api';

export interface DocsSectionTab {
  readonly id: DocsSectionTabId;
  readonly label: string;
}

export interface DocsStartOption {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly command: string;
}

export interface DocsInternalUseCase {
  readonly title: string;
  readonly summary: string;
}

export interface DocsAiModeCard {
  readonly title: string;
  readonly summary: string;
}

export interface DocsApiRouteRow {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly purpose: string;
}

export const MINDLIGHT_GITHUB_URL = 'https://github.com/Mind-Light-LLC/mindlight';

export const DOCS_TABS: readonly DocsSectionTab[] = [
  { id: 'get-started', label: 'Get Started' },
  { id: 'use-cases', label: 'Internal Use Cases' },
  { id: 'your-own-ai', label: 'Use Your Own AI' },
  { id: 'api', label: 'API' },
];

export const DOCS_START_OPTIONS: readonly DocsStartOption[] = [
  {
    id: 'browser',
    title: '1. Use in your browser (Free, no setup)',
    summary:
      'Open a workspace in 60 seconds with unlimited seats on the free Standard tier. Import CSVs, track grants and funds, and turn AI on or off anytime.',
    command: 'https://mindlight.studio/login',
  },
  {
    id: 'local',
    title: '2. Run locally on your computer',
    summary:
      'Clone from GitHub and run one script. Starts Postgres 17 and the web app at http://localhost:5173 in Plain Mode (PHIL_MODE=off) with zero AI keys required.',
    command:
      'git clone https://github.com/Mind-Light-LLC/mindlight.git && cd mindlight && ./start.sh',
  },
  {
    id: 'aws',
    title: '3. Deploy on your nonprofit AWS credits',
    summary:
      '501(c)(3) teams can deploy NonprofitSovereignStack inside their own AWS account on a new private Aurora Postgres database or an existing RDS Postgres schema.',
    command: 'npx cdk deploy NonprofitSovereignStack --context organizationSlug=your-org',
  },
];

export const DOCS_INTERNAL_USE_CASES: readonly DocsInternalUseCase[] = [
  {
    title: 'Track restricted grants and funds above QuickBooks',
    summary:
      'Keep QuickBooks, Xero, or your accountant spreadsheet as your general ledger. Tag expenses to specific grant awards, programs, and restricted funds, and pull a 90-day board summary anytime.',
  },
  {
    title: 'Clean up messy CSVs without silent overwrites',
    summary:
      'Combine donor and payment exports from PayPal, Stripe, Benevity, Keela, or Excel trackers with saved column mappings and duplicate detection.',
  },
  {
    title: 'Keep client and survivor records confidential in SQL',
    summary:
      'Shelters, legal aid clinics, housing teams, and youth programs can run in Plain Mode (PHIL_MODE=off) while Postgres Row-Level Security blocks restricted client rows from board and finance views.',
  },
  {
    title: 'Require human sign-off on changes',
    summary:
      'Spreadsheet imports, API scripts, and AI drafts stage into Waiting on you so a named human on your team approves changes before they hit your records.',
  },
];

export const DOCS_AI_MODES: readonly DocsAiModeCard[] = [
  {
    title: 'Managed Phil',
    summary: 'Works out of the box on Mind Light Cloud, citing your workspace records.',
  },
  {
    title: 'Paste your own Claude or OpenAI key',
    summary:
      'Use your own Anthropic, OpenAI, or OpenRouter billing inside Mind Light chat. Your key stays in your browser only and is never written to our database.',
  },
  {
    title: 'Connect Claude Code, Cursor, or Codex (MCP)',
    summary:
      'Hide Mind Light chat and connect your outside coding agent directly to your workspace over https://mindlight.studio/mcp.',
  },
  {
    title: 'Plain Mode (No AI)',
    summary:
      'Turn AI completely off across your workspace while keeping grants, funds, CSV cleanup, compliance calendars, and PDF/.docx exports active.',
  },
];

export const MCP_QUICK_COMMAND = `claude mcp add --transport http mindlight https://mindlight.studio/mcp \\
  --header "Authorization: Bearer mlk_phil_YOUR_KEY"`;

export const API_QUICK_CURL = `# Check your key and read fund balances
curl "https://api.mindlight.studio/v1/finance/funds?limit=25" \\
  -H "Authorization: Bearer $MINDLIGHT_API_KEY"

# Propose a change (stages for human approval)
curl -X POST https://api.mindlight.studio/v1/proposals \\
  -H "Authorization: Bearer $MINDLIGHT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"action":"grant_allocation_upsert","summary":"Allocate $25,000 Youth Grant"}'`;

export const LIVE_API_ENDPOINTS: readonly DocsApiRouteRow[] = [
  {
    method: 'GET',
    path: '/api/v1/me',
    purpose: 'Check workspace identity, active scopes, and rate-limit budget.',
  },
  {
    method: 'POST',
    path: '/api/v1/proposals',
    purpose: 'Stage a change into Waiting on you for a named human approver.',
  },
  {
    method: 'GET',
    path: '/api/v1/finance/funds',
    purpose: 'List restricted and unrestricted fund balances.',
  },
  {
    method: 'GET',
    path: '/api/v1/finance/board-pack',
    purpose: 'Pull a board financial summary (for example ?windowDays=90).',
  },
  {
    method: 'GET',
    path: '/api/v1/grant-applications',
    purpose: 'List active, submitted, or awarded grant applications.',
  },
  {
    method: 'GET',
    path: '/api/v1/grant-allocations',
    purpose: 'Read restricted grant allocations across programs.',
  },
  {
    method: 'GET',
    path: '/api/v1/programs',
    purpose: 'List programs and aggregate delivery metrics (no restricted PII).',
  },
  {
    method: 'GET',
    path: '/api/v1/compliance/posture',
    purpose: 'Read federal and state filing obligations (US-FED, US-CA).',
  },
  {
    method: 'GET',
    path: '/api/v1/work-items',
    purpose: 'List open staged items waiting for human review.',
  },
];
