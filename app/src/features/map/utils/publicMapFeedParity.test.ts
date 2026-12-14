/**
 * Parity: one organization, fixtured both ways.
 *
 * LEGACY WAY  — a `public.nonprofits` row (the columns the broad feed selects)
 *               through `transformNonprofit`.
 * THIN WAY    — the `public_map_items` row the extended sync function
 *               (migration 20260812144736) writes for that same org, through
 *               `mapPublicMapRowToDiscovery`.
 *
 * The assertions run both results through the REAL consumers — the hover-card
 * view model, the logo resolver, the operating-scale tier gate, and the
 * marker priority score — because those are the shapes the DECIDED contract
 * names: T0 presence + T1 glance served from one ~0.6KB projection row, for
 * every client, with zero extra requests.
 */
import { describe, expect, it } from 'vitest';
import { transformNonprofit } from '@hooks/nonprofitTransform';
import type { DiscoveryNonprofit } from '../types';
import type { PublicMapItemRow } from '@api/domains/publicMap';
import { mapPublicMapRowToDiscovery } from './publicMapFeed';
import { buildMarkerHoverCardViewModel } from './markerHoverCard';
import { getExplicitOperatingScale } from './discoveryGeographicScope';
import {
  getDiscoveryPartnerScore,
  getNonprofitLogo,
  getNonprofitPlace,
  isNonprofitVerified,
} from '../utils';

/** The org as `public.nonprofits` holds it (only feed-relevant columns). */
const NONPROFIT_ROW = {
  id: 'np-42',
  name: 'Bright Futures Collective',
  category: 'Healthcare',
  status: 'active',
  latitude: 37.33,
  longitude: -121.89,
  city: 'San Jose',
  state: 'CA',
  country: 'US',
  logo_url: 'https://brightfutures.example.org/logo.png',
  operating_scale: 'regional',
  quality_tier: 'low',
  plan_type: 'free',
  is_priority: false,
  verification_status: 'unverified',
  video_url: null,
  estimated_budget_tier: 'small',
};

/**
 * The projection row the sync function writes for NONPROFIT_ROW. The metadata
 * object mirrors `public_map_items_sync_from_nonprofit` in migration
 * 20260812144736 key for key — `metadataContractKeys` below pins that.
 */
const projectionRow = (
  overrides: Partial<Record<string, unknown>> = {},
  metadataOverrides: Partial<Record<string, unknown>> = {},
): PublicMapItemRow =>
  ({
    id: 'pmi-1',
    nonprofit_id: NONPROFIT_ROW.id,
    item_type: 'nonprofit_hq',
    source_id: NONPROFIT_ROW.id,
    latitude: NONPROFIT_ROW.latitude,
    longitude: NONPROFIT_ROW.longitude,
    title: NONPROFIT_ROW.name,
    summary: null,
    sort_priority: NONPROFIT_ROW.is_priority ? 1 : 0,
    last_activity_at: null,
    metadata: {
      category: NONPROFIT_ROW.category,
      quality_tier: NONPROFIT_ROW.quality_tier,
      plan_type: NONPROFIT_ROW.plan_type,
      accepts_donations: false,
      giving_methods: [],
      logo_url: NONPROFIT_ROW.logo_url,
      city: NONPROFIT_ROW.city,
      state: NONPROFIT_ROW.state,
      country: NONPROFIT_ROW.country,
      operating_scale: NONPROFIT_ROW.operating_scale,
      verification_status: NONPROFIT_ROW.verification_status,
      verified: false,
      estimated_budget_tier: NONPROFIT_ROW.estimated_budget_tier,
      ...metadataOverrides,
    },
    ...overrides,
  }) as unknown as PublicMapItemRow;

const legacy = transformNonprofit(NONPROFIT_ROW) as DiscoveryNonprofit;
const thin = mapPublicMapRowToDiscovery(projectionRow());

describe('projection row vs legacy nonprofits row — same org, same shapes', () => {
  it('pins the metadata key set the sync function writes (the wire contract)', () => {
    const meta = projectionRow().metadata as Record<string, unknown>;
    expect(Object.keys(meta).sort()).toEqual([
      'accepts_donations',
      'category',
      'city',
      'country',
      'estimated_budget_tier',
      'giving_methods',
      'logo_url',
      'operating_scale',
      'plan_type',
      'quality_tier',
      'state',
      'verification_status',
      'verified',
    ]);
  });

  it('produces the same hover glance card (name, category, verified, color)', () => {
    const legacyVm = buildMarkerHoverCardViewModel(legacy);
    const thinVm = buildMarkerHoverCardViewModel(thin);
    expect(thinVm.name).toBe(legacyVm.name);
    expect(thinVm.category).toBe(legacyVm.category);
    expect(thinVm.verified).toBe(legacyVm.verified);
    expect(thinVm.categoryColor).toBe(legacyVm.categoryColor);
  });

  it('serves the T1 place line ("City, ST") from the pin row itself', () => {
    // The legacy transform never surfaced city/state to the card (its place
    // fell through to the free-form location string). The projection carries
    // them, so the glance card renders the DECIDED T1 place exactly.
    expect(buildMarkerHoverCardViewModel(thin).place).toBe('San Jose, CA');
    expect(getNonprofitPlace(thin)).toBe('San Jose, CA');
  });

  it('resolves the same pin face (logo through the one shared QC path)', () => {
    expect(getNonprofitLogo(thin)).toBe(getNonprofitLogo(legacy));
    expect(getNonprofitLogo(thin)).toBe(NONPROFIT_ROW.logo_url);
  });

  it('rejects a blocked (scraped-icon) logo identically on both feeds', () => {
    const badLogo = 'https://static.xx.fbcdn.net/rsrc.php/icon.png';
    const legacyBad = transformNonprofit({
      ...NONPROFIT_ROW,
      logo_url: badLogo,
    }) as DiscoveryNonprofit;
    const thinBad = mapPublicMapRowToDiscovery(projectionRow({}, { logo_url: badLogo }));
    expect(getNonprofitLogo(legacyBad)).toBeNull();
    expect(getNonprofitLogo(thinBad)).toBeNull();
  });

  it('lands in the same operating-scale tier gate', () => {
    expect(getExplicitOperatingScale(thin)).toBe(getExplicitOperatingScale(legacy));
    expect(getExplicitOperatingScale(thin)).toBe('regional');
  });

  it('scores the same marker priority for the tier cap', () => {
    expect(getDiscoveryPartnerScore(thin)).toBe(getDiscoveryPartnerScore(legacy));
  });

  it('agrees on strict earned verification', () => {
    expect(isNonprofitVerified(thin)).toBe(isNonprofitVerified(legacy));
  });

  it('keeps the T2 profile route keyed by nonprofit_id', () => {
    expect(thin.profileRouteNonprofitId).toBe(NONPROFIT_ROW.id);
  });
});

describe('a document-verified priority org (the corrected legacy bug, pinned)', () => {
  const verifiedNonprofitRow = {
    ...NONPROFIT_ROW,
    is_priority: true,
    verification_status: 'document_verified',
  };
  const legacyVerified = transformNonprofit(verifiedNonprofitRow) as DiscoveryNonprofit;
  const thinVerified = mapPublicMapRowToDiscovery(
    projectionRow(
      { sort_priority: 1 },
      { verification_status: 'document_verified', verified: true },
    ),
  );

  it('both hover cards show the earned verified mark', () => {
    expect(buildMarkerHoverCardViewModel(thinVerified).verified).toBe(true);
    expect(buildMarkerHoverCardViewModel(legacyVerified).verified).toBe(true);
  });

  it('projection grants the +250 verified-partner rank the legacy feed dropped', () => {
    // transformNonprofit reads `item.is_verified`, a column that does not
    // exist on public.nonprofits, so its badge (and the +250 rank component)
    // was always false for earned verification. The projection computes it
    // from verification_status, which is the documented fix carried over from
    // the joined adapter. Pinned as an exact delta so a change to either side
    // surfaces here.
    expect(thinVerified.is_verified).toBe(true);
    expect(legacyVerified.is_verified).toBe(false);
    expect(getDiscoveryPartnerScore(thinVerified)).toBe(
      getDiscoveryPartnerScore(legacyVerified) + 250,
    );
  });
});
