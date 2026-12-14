/**
 * Phil grant_live_scan golden eval fixtures (Edge / Deno runtime).
 *
 * Pure data the Deno suite consumes (fake port, fake clock, no network):
 *   - `mixedVerification`: four scripted web candidates where exactly one is
 *     fresh (cited + open + not tracked), one is already in the corpus (URL
 *     normalization must catch the www/trailing-slash variant), one has no
 *     backing citation (dropped), and one is past deadline (dropped).
 *   - `allAlreadyTracked`: everything verified is already in the corpus; the
 *     turn completes claim-free instead of abstaining.
 *   - `nothingVerified`: no candidate has a cited host; the turn abstains.
 *   - `noLedger`: an empty Mission Ledger abstains BEFORE any web call.
 *   - `searchFailed`: the grounded call fails; the turn abstains with the
 *     unavailable copy (and the port logged the model id loudly).
 *
 * The scripted clock for every case is 2026-07-13T12:00:00Z. Pure data; no
 * I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { LedgerSnapshot } from './grantSearch.port.ts';
import type { CorpusKeyRow } from './grantLiveScan.io.ts';

/** The fixed "now" every golden case runs under. */
export const LIVE_SCAN_GOLDEN_NOW_ISO = '2026-07-13T12:00:00.000Z';

/** The scripted grounded-search outcome for one case. */
export type ScriptedWebOutcome =
  { kind: 'reply'; webText: string; citationUrls: string[] } | { kind: 'failure' };

/** One pure grant_live_scan golden fixture. */
export interface GrantLiveScanGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  ledger: LedgerSnapshot;
  scripted: ScriptedWebOutcome;
  corpusRows: CorpusKeyRow[];
  expectedStatus: 'completed' | 'abstained';
  /** For completed cases: the fresh row titles, in order. */
  expectedFreshTitles?: string[];
  /** For completed cases: how many verified rows were already tracked. */
  expectedKnownCount?: number;
  /** Whether the fixture expects the web call to have happened at all. */
  expectsWebCall: boolean;
}

const MESSAGE_BASE: Omit<SkillMessage, 'text'> = {
  userId: 'user-1',
  nonprofitId: 'np-1',
  channel: 'dashboard',
  sessionToken: 'session-token',
  receivedAt: LIVE_SCAN_GOLDEN_NOW_ISO,
};

const SESSION: SkillSession = { id: 'session-1', nonprofitId: 'np-1', channel: 'dashboard' };

const SCAN_TEXT = 'Scan the web for new grants for us that are not in our system';

const FULL_LEDGER: LedgerSnapshot = {
  mission: {
    rowId: 'mission-row-1',
    missionStatement: 'End housing instability for survivors of domestic violence.',
    primaryPopulation: 'survivors of domestic violence',
    geographicScope: 'California',
  },
  pillars: [
    { rowId: 'pillar-row-1', description: 'Transitional housing navigation' },
    { rowId: 'pillar-row-2', description: 'Financial security coaching' },
  ],
};

const EMPTY_LEDGER: LedgerSnapshot = { mission: null, pillars: [] };

/** Candidate A: fresh (cited, open, not tracked). */
const FRESH_TITLE = 'Transitional Housing Assistance Grants';
/** Candidate B: verified but already tracked (corpus URL differs only by www + trailing slash). */
const KNOWN_TITLE = 'Community Food Projects Competitive Grants Program';

const MIXED_WEB_TEXT = JSON.stringify({
  opportunities: [
    {
      title: FRESH_TITLE,
      funderName: 'DOJ Office on Violence Against Women',
      deadline: 'July 21, 2026',
      applicationUrl: 'https://justice.gov/ovw/transitional-housing-fy26',
      whyFit: 'Funds housing stability services for survivors, matching the housing pillar.',
    },
    {
      title: KNOWN_TITLE,
      funderName: 'USDA NIFA',
      deadline: 'July 16, 2026',
      applicationUrl: 'https://grants.gov/opportunity/cfpcgp-2026',
      whyFit: 'Community food security projects.',
    },
    {
      title: 'Ghost Foundation Housing Fund',
      funderName: 'Ghost Foundation',
      deadline: 'August 30, 2026',
      applicationUrl: 'https://ghost-foundation.example.org/apply',
      whyFit: 'Housing grants, but no search result backs this page.',
    },
    {
      title: 'Reemployment Demonstration Grant',
      funderName: 'US Department of Labor',
      deadline: 'June 1, 2026',
      applicationUrl: 'https://dol.gov/eta/reemployment-fy26',
      whyFit: 'Workforce outcomes, but the deadline already passed.',
    },
  ],
});

const MIXED_CITATION_URLS = [
  'https://www.justice.gov/ovw/transitional-housing-fy26',
  'https://www.grants.gov/opportunity/cfpcgp-2026',
  'https://www.dol.gov/eta/reemployment-fy26',
];

/** The corpus already tracks candidate B (URL variant + exact title/funder). */
const MIXED_CORPUS_ROWS: CorpusKeyRow[] = [
  {
    applicationUrl: 'https://www.grants.gov/opportunity/cfpcgp-2026/',
    additionalInfoUrl: null,
    title: KNOWN_TITLE,
    funderName: 'USDA National Institute of Food and Agriculture',
  },
];

export const GRANT_LIVE_SCAN_GOLDEN_CASES: GrantLiveScanGoldenCase[] = [
  {
    name: 'mixedVerification',
    message: { ...MESSAGE_BASE, text: SCAN_TEXT },
    session: SESSION,
    ledger: FULL_LEDGER,
    scripted: { kind: 'reply', webText: MIXED_WEB_TEXT, citationUrls: MIXED_CITATION_URLS },
    corpusRows: MIXED_CORPUS_ROWS,
    expectedStatus: 'completed',
    expectedFreshTitles: [FRESH_TITLE],
    expectedKnownCount: 1,
    expectsWebCall: true,
  },
  {
    name: 'allAlreadyTracked',
    message: { ...MESSAGE_BASE, text: SCAN_TEXT },
    session: SESSION,
    ledger: FULL_LEDGER,
    scripted: {
      kind: 'reply',
      webText: JSON.stringify({
        opportunities: [
          {
            title: KNOWN_TITLE,
            funderName: 'USDA NIFA',
            deadline: 'July 16, 2026',
            applicationUrl: 'https://grants.gov/opportunity/cfpcgp-2026',
            whyFit: 'Community food security projects.',
          },
        ],
      }),
      citationUrls: ['https://www.grants.gov/opportunity/cfpcgp-2026'],
    },
    corpusRows: MIXED_CORPUS_ROWS,
    expectedStatus: 'completed',
    expectedFreshTitles: [],
    expectedKnownCount: 1,
    expectsWebCall: true,
  },
  {
    name: 'nothingVerified',
    message: { ...MESSAGE_BASE, text: SCAN_TEXT },
    session: SESSION,
    ledger: FULL_LEDGER,
    scripted: {
      kind: 'reply',
      webText: JSON.stringify({
        opportunities: [
          {
            title: 'Uncited Grant One',
            funderName: 'Nowhere Fund',
            deadline: 'September 1, 2026',
            applicationUrl: 'https://nowhere-fund.example.com/apply',
            whyFit: 'No citation backs this.',
          },
        ],
      }),
      citationUrls: ['https://www.unrelated-news-site.example.net/story'],
    },
    corpusRows: [],
    expectedStatus: 'abstained',
    expectsWebCall: true,
  },
  {
    name: 'noLedger',
    message: { ...MESSAGE_BASE, text: SCAN_TEXT },
    session: SESSION,
    ledger: EMPTY_LEDGER,
    scripted: { kind: 'reply', webText: '{"opportunities":[]}', citationUrls: [] },
    corpusRows: [],
    expectedStatus: 'abstained',
    expectsWebCall: false,
  },
  {
    name: 'searchFailed',
    message: { ...MESSAGE_BASE, text: SCAN_TEXT },
    session: SESSION,
    ledger: FULL_LEDGER,
    scripted: { kind: 'failure' },
    corpusRows: [],
    expectedStatus: 'abstained',
    expectsWebCall: true,
  },
];
