/**
 * Mission Ledger fixture — Wave 0 visual + test seed
 *
 * Hand-built data that mirrors the Sprint 1.1 schema spec (see
 * `.build/sprints/1.1.yaml` and `docs/engineering/MISSION_LEDGER.md`).
 *
 * The shape here is the Wave 0 contract with the API agent: when
 * `src/api/domains/missionLedger.ts` lands, its return types must
 * be assignable to the types exported below, so the view wires up
 * with a one-line swap.
 *
 * Source attribution mirrors the bootstrap envelope from Sprint 1.2
 * (IRS 990 / Candid / website import) so empty-vs-bootstrapped states
 * can both be exercised without a network call.
 */
// ── Source attribution ─────────────────────────────────────────────────────

/**
 * Source-class hint used by the citation pill in Sprint 1.3. Kept inline
 * here (not imported from `supabase/functions/_shared/philEvidenceTypes.ts`)
 * because the dashboard app must not reach into the edge-function tree —
 * see `AGENTS.md` monorepo boundary rules. Sprint 1.3 will land a
 * dashboard-side mirror in `src/api/domains/` and consumers will swap to it.
 */
export type MissionLedgerSourceClass =
  'official' | 'verified_internal' | 'grant_history' | 'structured_public' | 'grounded_fallback';

/**
 * Where a Ledger field came from. `phil_bootstrap` covers the Sprint 1.2
 * starter ledger; the admin/volunteer values cover Sprint 1.4 edits.
 */
export type MissionLedgerSource =
  | 'phil_bootstrap'
  | 'admin_edit'
  | 'volunteer_edit'
  | 'imported_website'
  | 'imported_irs_990'
  | 'imported_candid';

export interface MissionLedgerAttribution {
  source: MissionLedgerSource;
  /** ISO 8601 timestamp. */
  updatedAt: string;
  /** Display label of the person/system author (null for bootstrap). */
  authorLabel: string | null;
  /** Optional URL when the source is a public document. */
  sourceUrl: string | null;
  /** Optional class hint used by the citation pill in Sprint 1.3. */
  sourceClass: MissionLedgerSourceClass | null;
}

// ── Mission ────────────────────────────────────────────────────────────────

export interface MissionLedgerMission {
  /** UUID from `nonprofit_mission.id`. */
  id: string;
  /** UUID of the owning nonprofit. */
  nonprofitId: string;
  /** Short single-line mission statement; null until populated. */
  statement: string | null;
  /** Longer-form description / theory of change; null until populated. */
  narrative: string | null;
  /** ISO timestamp; null until first published. */
  publishedAt: string | null;
  attribution: MissionLedgerAttribution;
}

// ── Pillars ────────────────────────────────────────────────────────────────

export interface MissionLedgerPillar {
  /** UUID from `nonprofit_pillars.id`. */
  id: string;
  nonprofitId: string;
  /** Short name (1-4 words). */
  name: string;
  /** Single sentence describing the pillar. */
  summary: string;
  /** Display order, ascending. */
  orderIndex: number;
  /** ISO timestamp; non-null means archived. */
  archivedAt: string | null;
  attribution: MissionLedgerAttribution;
}

// ── Aspirations ────────────────────────────────────────────────────────────

export type MissionLedgerAspirationStatus = 'active' | 'achieved' | 'retired';

export interface MissionLedgerAspiration {
  /** UUID from `nonprofit_aspirations.id`. */
  id: string;
  nonprofitId: string;
  /** Optional pillar this aspiration ladders up to. */
  pillarId: string | null;
  /** North-star headline. */
  headline: string;
  /** Optional time horizon in plain language (e.g. "by 2030"). */
  horizon: string | null;
  status: MissionLedgerAspirationStatus;
  attribution: MissionLedgerAttribution;
}

// ── Voice profile ──────────────────────────────────────────────────────────

/**
 * Volunteer role cannot read voice_profile per Sprint 1.1 RLS.
 * The view receives `null` for that role; the section should still
 * render with a tasteful redaction note.
 */
export interface MissionLedgerVoiceProfile {
  /** UUID from `nonprofit_voice_profile.id`. */
  id: string;
  nonprofitId: string;
  /** Adjectives the org uses to describe its tone. */
  toneDescriptors: string[];
  /** Short do-list (each item one line). */
  doExamples: string[];
  /** Short don't-list (each item one line). */
  dontExamples: string[];
  attribution: MissionLedgerAttribution;
}

// ── Composite envelope (what the view consumes) ────────────────────────────

/**
 * Container for the four read-only sections plus a small metadata block
 * for the bootstrap banner. `voiceProfile` may be `null` when the caller
 * is a volunteer (RLS).
 */
export interface MissionLedgerSnapshot {
  nonprofitId: string;
  mission: MissionLedgerMission | null;
  pillars: MissionLedgerPillar[];
  aspirations: MissionLedgerAspiration[];
  voiceProfile: MissionLedgerVoiceProfile | null;
  /** True until the org has accepted a first revision. */
  isBootstrapping: boolean;
  /** ISO timestamp of the most recent revision across any section. */
  lastRevisedAt: string | null;
}

// ── Sample data ────────────────────────────────────────────────────────────

const FIXTURE_NONPROFIT_ID = 'fixture-nonprofit-0001';
const FIXTURE_TIMESTAMP = '2026-05-22T15:00:00.000Z';

const bootstrapAttribution: MissionLedgerAttribution = {
  source: 'phil_bootstrap',
  updatedAt: FIXTURE_TIMESTAMP,
  authorLabel: null,
  sourceUrl: null,
  sourceClass: 'structured_public',
};

const adminAttribution: MissionLedgerAttribution = {
  source: 'admin_edit',
  updatedAt: FIXTURE_TIMESTAMP,
  authorLabel: 'Mind Light Admin',
  sourceUrl: null,
  sourceClass: 'verified_internal',
};

/**
 * Populated snapshot — exercises every section so visual review can
 * confirm spacing, ordering, and copy without a backend.
 */
export const populatedMissionLedgerFixture: MissionLedgerSnapshot = {
  nonprofitId: FIXTURE_NONPROFIT_ID,
  mission: {
    id: 'mission-001',
    nonprofitId: FIXTURE_NONPROFIT_ID,
    statement: 'Unlock proof-grade transparency for every mission-driven nonprofit.',
    narrative:
      'We help nonprofits make their work legible to donors, funders, and the communities they serve by combining structured data with verifiable evidence.',
    publishedAt: FIXTURE_TIMESTAMP,
    attribution: adminAttribution,
  },
  pillars: [
    {
      id: 'pillar-001',
      nonprofitId: FIXTURE_NONPROFIT_ID,
      name: 'Transparency',
      summary: 'Every dollar and every outcome is traceable to a primary source.',
      orderIndex: 0,
      archivedAt: null,
      attribution: bootstrapAttribution,
    },
    {
      id: 'pillar-002',
      nonprofitId: FIXTURE_NONPROFIT_ID,
      name: 'Capacity',
      summary: 'Free leverage for under-resourced operators and volunteers.',
      orderIndex: 1,
      archivedAt: null,
      attribution: bootstrapAttribution,
    },
    {
      id: 'pillar-003',
      nonprofitId: FIXTURE_NONPROFIT_ID,
      name: 'Trust',
      summary: 'Earn donor confidence by defaulting to evidence over claims.',
      orderIndex: 2,
      archivedAt: null,
      attribution: bootstrapAttribution,
    },
  ],
  aspirations: [
    {
      id: 'aspiration-001',
      nonprofitId: FIXTURE_NONPROFIT_ID,
      pillarId: 'pillar-001',
      headline: 'A public, audit-ready transparency record for every onboarded org.',
      horizon: 'by 2028',
      status: 'active',
      attribution: adminAttribution,
    },
    {
      id: 'aspiration-002',
      nonprofitId: FIXTURE_NONPROFIT_ID,
      pillarId: 'pillar-002',
      headline: 'A nonprofit operator saves a full workday each week using Phil.',
      horizon: 'by 2027',
      status: 'active',
      attribution: bootstrapAttribution,
    },
  ],
  voiceProfile: {
    id: 'voice-001',
    nonprofitId: FIXTURE_NONPROFIT_ID,
    toneDescriptors: ['precise', 'warm', 'non-overclaiming'],
    doExamples: [
      'Cite a primary source whenever a number appears.',
      'Distinguish what is built from what is proven.',
    ],
    dontExamples: [
      'Do not imply traction the organization has not yet earned.',
      'Do not use em dashes in external copy.',
    ],
    attribution: adminAttribution,
  },
  isBootstrapping: false,
  lastRevisedAt: FIXTURE_TIMESTAMP,
};

/**
 * Empty snapshot — what a freshly onboarded org sees in the seconds
 * before the bootstrap edge function completes. The view must render
 * the empty state cleanly against this shape.
 */
export const emptyMissionLedgerFixture: MissionLedgerSnapshot = {
  nonprofitId: FIXTURE_NONPROFIT_ID,
  mission: null,
  pillars: [],
  aspirations: [],
  voiceProfile: null,
  isBootstrapping: true,
  lastRevisedAt: null,
};

// ── Review-flow fixture (Sprint 1.2 Wave 2) ────────────────────────────────

const irs990Attribution: MissionLedgerAttribution = {
  source: 'imported_irs_990',
  updatedAt: FIXTURE_TIMESTAMP,
  authorLabel: 'IRS Form 990 (FY24)',
  sourceUrl: 'https://example.org/irs/990/fixture-2024.pdf',
  sourceClass: 'official',
};

const candidAttribution: MissionLedgerAttribution = {
  source: 'imported_candid',
  updatedAt: FIXTURE_TIMESTAMP,
  authorLabel: 'Candid partner profile',
  sourceUrl: 'https://candid.org/fixture-org',
  sourceClass: 'structured_public',
};

const websiteAttribution: MissionLedgerAttribution = {
  source: 'imported_website',
  updatedAt: FIXTURE_TIMESTAMP,
  authorLabel: 'mindlight.studio crawl',
  sourceUrl: 'https://mindlight.studio/about',
  sourceClass: 'structured_public',
};

/**
 * Mixed-source draft Ledger — what the bootstrapper produces on a
 * happy path that hits IRS 990 + Candid + the org website. Used by
 * the Sprint 1.2 review-flow visual harness so the source-attribution
 * badges can be reviewed against every variant.
 *
 * `isBootstrapping: false` because the draft has finished writing;
 * the review flow uses this snapshot to render the per-row controls,
 * not the loading state.
 */
export const reviewFlowMixedSourcesFixture: MissionLedgerSnapshot = {
  nonprofitId: FIXTURE_NONPROFIT_ID,
  mission: {
    id: 'mission-review-001',
    nonprofitId: FIXTURE_NONPROFIT_ID,
    statement:
      'Help under-resourced nonprofits prove their impact with transparent, evidence-based reporting.',
    narrative:
      'Drawn from the org website and reconciled against the latest IRS 990 program-service narrative. Review for tone before accepting.',
    publishedAt: null,
    attribution: websiteAttribution,
  },
  pillars: [
    {
      id: 'pillar-review-001',
      nonprofitId: FIXTURE_NONPROFIT_ID,
      name: 'Direct service',
      summary: 'Programs that put resources directly in the hands of the people we serve.',
      orderIndex: 0,
      archivedAt: null,
      attribution: irs990Attribution,
    },
    {
      id: 'pillar-review-002',
      nonprofitId: FIXTURE_NONPROFIT_ID,
      name: 'Community partnerships',
      summary: 'Long-term collaborations with the orgs already trusted by the community.',
      orderIndex: 1,
      archivedAt: null,
      attribution: candidAttribution,
    },
    {
      id: 'pillar-review-003',
      nonprofitId: FIXTURE_NONPROFIT_ID,
      name: 'Open data',
      summary: 'Everything we publish can be downloaded, audited, and reused.',
      orderIndex: 2,
      archivedAt: null,
      attribution: websiteAttribution,
    },
  ],
  aspirations: [
    {
      id: 'aspiration-review-001',
      nonprofitId: FIXTURE_NONPROFIT_ID,
      pillarId: 'pillar-review-001',
      headline: 'Every program publishes outcomes within 90 days of the fiscal year close.',
      horizon: 'by 2027',
      status: 'active',
      attribution: bootstrapAttribution,
    },
    {
      id: 'aspiration-review-002',
      nonprofitId: FIXTURE_NONPROFIT_ID,
      pillarId: 'pillar-review-002',
      headline: 'Half of all new programs are co-designed with community partners.',
      horizon: 'by 2028',
      status: 'active',
      attribution: candidAttribution,
    },
  ],
  voiceProfile: {
    id: 'voice-review-001',
    nonprofitId: FIXTURE_NONPROFIT_ID,
    toneDescriptors: ['plain', 'direct', 'never overclaiming'],
    doExamples: [
      'Lead with the population served, then the outcome, then the evidence.',
      'Cite the year and the source on every number.',
    ],
    dontExamples: [
      'Do not promise outcomes the data does not yet support.',
      'Do not use em dashes in external copy.',
    ],
    attribution: bootstrapAttribution,
  },
  isBootstrapping: false,
  lastRevisedAt: FIXTURE_TIMESTAMP,
};
