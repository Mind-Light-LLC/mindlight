import { describe, expect, it } from 'vitest';

import type { Aspiration, Mission, Pillar, VoiceProfile } from '@api';
import {
  BOOTSTRAP_SOURCE_SYSTEM,
  hasBootstrapRun,
  isEmptyLedger,
  toReviewSnapshot,
  type LedgerRowSet,
} from './toReviewSnapshot';

/**
 * Column names here are the live ones, introspected from the database on
 * 2026-08-26 (`information_schema.columns`), not copied from the migration.
 */

const ORG = 'org-1';

function missionRow(over: Partial<Mission> = {}): Mission {
  return {
    id: 'mission-1',
    nonprofit_id: ORG,
    tenant_id: ORG,
    mission_statement: 'We feed people.',
    vision_statement: 'A fed city.',
    theory_of_change: 'Meals lead to stability.',
    primary_population: null,
    problem_statement: null,
    geographic_scope: null,
    source_attribution: {
      mission_statement: { source: 'website_crawl', source_ref: 'https://x.org/about' },
    },
    updated_by: null,
    source_system: BOOTSTRAP_SOURCE_SYSTEM,
    source_record_id: null,
    created_at: '2026-08-26T10:00:00.000Z',
    updated_at: '2026-08-26T10:00:00.000Z',
    deleted_at: null,
    ...over,
  } as Mission;
}

function pillarRow(over: Partial<Pillar> = {}): Pillar {
  return {
    id: 'pillar-1',
    nonprofit_id: ORG,
    tenant_id: ORG,
    slug: 'food-access',
    name: 'Food access',
    description: 'Getting meals to people.',
    display_order: 1,
    archived_at: null,
    source_attribution: {},
    updated_by: null,
    source_system: BOOTSTRAP_SOURCE_SYSTEM,
    source_record_id: null,
    created_at: '2026-08-26T10:00:00.000Z',
    updated_at: '2026-08-26T10:00:00.000Z',
    deleted_at: null,
    ...over,
  } as Pillar;
}

function aspirationRow(over: Partial<Aspiration> = {}): Aspiration {
  return {
    id: 'asp-1',
    nonprofit_id: ORG,
    tenant_id: ORG,
    pillar_id: null,
    title: 'Serve 1M meals',
    description: null,
    target_horizon: 'by 2030',
    metric: null,
    retired_at: null,
    source_attribution: {},
    updated_by: null,
    source_system: BOOTSTRAP_SOURCE_SYSTEM,
    source_record_id: null,
    created_at: '2026-08-26T10:00:00.000Z',
    updated_at: '2026-08-26T10:00:00.000Z',
    deleted_at: null,
    ...over,
  } as Aspiration;
}

function voiceRow(over: Partial<VoiceProfile> = {}): VoiceProfile {
  return {
    id: 'voice-1',
    nonprofit_id: ORG,
    tenant_id: ORG,
    tone: 'warm, direct, plainspoken',
    style_notes: null,
    do_examples: ['Say who we serve'],
    dont_examples: [],
    vocabulary_preferences: {},
    source_attribution: {},
    updated_by: null,
    source_system: BOOTSTRAP_SOURCE_SYSTEM,
    source_record_id: null,
    created_at: '2026-08-26T10:00:00.000Z',
    updated_at: '2026-08-26T11:00:00.000Z',
    deleted_at: null,
    ...over,
  } as VoiceProfile;
}

function rowSet(over: Partial<LedgerRowSet> = {}): LedgerRowSet {
  return {
    nonprofitId: ORG,
    mission: missionRow(),
    pillars: [pillarRow()],
    aspirations: [aspirationRow()],
    voiceProfile: voiceRow(),
    ...over,
  };
}

describe('toReviewSnapshot', () => {
  it('maps every section onto the shape the review flow renders', () => {
    const snap = toReviewSnapshot(rowSet());

    expect(snap.mission?.statement).toBe('We feed people.');
    expect(snap.mission?.narrative).toBe('Meals lead to stability.');
    expect(snap.pillars).toHaveLength(1);
    expect(snap.pillars[0]).toMatchObject({ name: 'Food access', orderIndex: 1 });
    expect(snap.aspirations[0]).toMatchObject({ headline: 'Serve 1M meals', horizon: 'by 2030' });
    expect(snap.voiceProfile?.toneDescriptors).toEqual(['warm', 'direct', 'plainspoken']);
    expect(snap.voiceProfile?.doExamples).toEqual(['Say who we serve']);
  });

  it('reads the source off the per-field attribution map, not just source_system', () => {
    const snap = toReviewSnapshot(rowSet());
    expect(snap.mission?.attribution.source).toBe('imported_website');
    expect(snap.mission?.attribution.sourceUrl).toBe('https://x.org/about');
    // A row whose attribution names no source falls back to the bootstrap marker.
    expect(snap.pillars[0].attribution.source).toBe('phil_bootstrap');
  });

  it('leaves an unaccepted starter unpublished but still renderable', () => {
    const snap = toReviewSnapshot(rowSet());
    // publishedAt tracks acceptance...
    expect(snap.mission?.publishedAt).toBeNull();
    // ...but isBootstrapping must NOT, or the review flow renders its loading
    // skeleton over the very starter the admin came here to review.
    expect(snap.isBootstrapping).toBe(false);
  });

  it('marks isBootstrapping only when there is nothing to review yet', () => {
    const empty = toReviewSnapshot({
      nonprofitId: ORG,
      mission: null,
      pillars: [],
      aspirations: [],
      voiceProfile: null,
    });
    expect(empty.isBootstrapping).toBe(true);
  });

  it('stamps publishedAt once a row has moved off the bootstrap source_system', () => {
    const snap = toReviewSnapshot(rowSet({ mission: missionRow({ source_system: 'admin_edit' }) }));
    expect(snap.mission?.attribution.source).toBe('imported_website');
    expect(snap.mission?.publishedAt).toBe('2026-08-26T10:00:00.000Z');
  });

  it('drops archived pillars and reports the latest revision across sections', () => {
    const snap = toReviewSnapshot(
      rowSet({
        pillars: [pillarRow(), pillarRow({ id: 'p2', archived_at: '2026-08-01T00:00:00Z' })],
      }),
    );
    expect(snap.pillars).toHaveLength(1);
    // The voice row is the newest at 11:00.
    expect(snap.lastRevisedAt).toBe('2026-08-26T11:00:00.000Z');
  });

  it('survives a jsonb array that is not an array of strings', () => {
    const snap = toReviewSnapshot(
      rowSet({ voiceProfile: voiceRow({ do_examples: [{ oops: true }, 'keep me'] as never }) }),
    );
    expect(snap.voiceProfile?.doExamples).toEqual(['keep me']);
  });

  it('renders a volunteer-shaped read (no voice profile) without throwing', () => {
    const snap = toReviewSnapshot(rowSet({ voiceProfile: null }));
    expect(snap.voiceProfile).toBeNull();
    expect(snap.mission?.statement).toBe('We feed people.');
  });
});

describe('isEmptyLedger', () => {
  it('is true for an org the bootstrapper has never run against', () => {
    expect(
      isEmptyLedger({
        nonprofitId: ORG,
        mission: null,
        pillars: [],
        aspirations: [],
        voiceProfile: null,
      }),
    ).toBe(true);
  });

  it('is true when a mission row exists but carries no statement', () => {
    expect(
      isEmptyLedger({
        nonprofitId: ORG,
        mission: missionRow({ mission_statement: null }),
        pillars: [],
        aspirations: [],
        voiceProfile: null,
      }),
    ).toBe(true);
  });

  it('is false as soon as any section has content', () => {
    expect(isEmptyLedger({ ...rowSet(), mission: null, voiceProfile: null, aspirations: [] })).toBe(
      false,
    );
  });
});

describe('hasBootstrapRun', () => {
  it('is false for an org the bootstrapper has never touched', () => {
    expect(
      hasBootstrapRun({
        nonprofitId: ORG,
        mission: null,
        pillars: [],
        aspirations: [],
        voiceProfile: null,
      }),
    ).toBe(false);
  });

  it('reads off the mission row, which every team member can see', () => {
    // A staff-tier viewer gets no voice profile from RLS. Without this the org
    // would look never-run to them and re-crawl the site on every visit.
    expect(
      hasBootstrapRun({
        nonprofitId: ORG,
        mission: missionRow({ mission_statement: null }),
        pillars: [],
        aspirations: [],
        voiceProfile: null,
      }),
    ).toBe(true);
  });

  it('is false when the only rows came from another writer', () => {
    expect(
      hasBootstrapRun({
        nonprofitId: ORG,
        mission: missionRow({ source_system: 'phil-v3' }),
        pillars: [],
        aspirations: [],
        voiceProfile: null,
      }),
    ).toBe(false);
  });
});
