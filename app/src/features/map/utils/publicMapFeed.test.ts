/**
 * The public map mapper. Whatever this returns is what a donor sees before
 * deciding to give: whether an org accepts donations, whether it carries a
 * verified badge, and where it is. Wrong output here is a false claim shown
 * to the public, so the trust-bearing fields are pinned and the permissive
 * cases (truthy-but-not-true metadata) are asserted to fail closed.
 *
 * The adapter reads ONE `public_map_items` row and nothing else — there is no
 * `nonprofits` join anymore. Every T1 glance field (name, category,
 * city/state, verified, logo) rides in trigger-written `metadata`
 * (migration 20260812144736), and a row synced before that migration simply
 * lacks the keys, so absence must degrade to null/false, never to a guess.
 */
import { describe, expect, it } from 'vitest';
import { mapPublicMapRowToDiscovery, mapPublicMapRowsToDiscovery } from './publicMapFeed';
import type { PublicMapItemRow } from '@api/domains/publicMap';

type RowOverrides = Partial<Record<string, unknown>> & { metadata?: unknown };

/** Builds a projection row; a test states only the fields it cares about. */
const row = (overrides: RowOverrides = {}): PublicMapItemRow =>
  ({
    id: 'item-1',
    nonprofit_id: 'np-1',
    item_type: 'nonprofit_hq',
    title: 'Test Org',
    summary: null,
    latitude: 34.01,
    longitude: -118.49,
    source_id: 'src-1',
    sort_priority: 0,
    metadata: null,
    last_activity_at: null,
    ...overrides,
  }) as unknown as PublicMapItemRow;

describe('accepts_donations — the flag that offers a donor a give button', () => {
  it('is true only for a strict boolean true in metadata', () => {
    expect(
      mapPublicMapRowToDiscovery(row({ metadata: { accepts_donations: true } })).accepts_donations,
    ).toBe(true);
  });

  it('FAILS CLOSED for truthy-but-not-true values', () => {
    for (const value of ['true', 1, 'yes', {}, [], 'TRUE']) {
      const mapped = mapPublicMapRowToDiscovery(row({ metadata: { accepts_donations: value } }));
      expect(mapped.accepts_donations, `accepted ${JSON.stringify(value)}`).toBe(false);
    }
  });

  it('is false when metadata is missing, null, or not an object', () => {
    for (const metadata of [null, undefined, 'string', 42, ['array']]) {
      expect(mapPublicMapRowToDiscovery(row({ metadata })).accepts_donations).toBe(false);
    }
  });
});

describe('giving_methods', () => {
  it('keeps only string entries, dropping malformed ones', () => {
    const mapped = mapPublicMapRowToDiscovery(
      row({ metadata: { giving_methods: ['card', 42, null, 'ach', { x: 1 }] } }),
    );
    expect(mapped.giving_methods).toEqual(['card', 'ach']);
  });

  it('is an empty array when absent or not an array', () => {
    expect(mapPublicMapRowToDiscovery(row({ metadata: {} })).giving_methods).toEqual([]);
    expect(
      mapPublicMapRowToDiscovery(row({ metadata: { giving_methods: 'card' } })).giving_methods,
    ).toEqual([]);
  });
});

describe('verified badge — a public trust claim', () => {
  // Verification now travels in the projection row itself:
  // metadata.verification_status verbatim (read through the canonical helper
  // in config/verifiedStatuses) plus the server-computed metadata.verified
  // boolean the sync function writes for thin clients.
  it('is true for a verification_status that counts as verified', () => {
    for (const status of ['document_verified', 'fully_verified']) {
      const mapped = mapPublicMapRowToDiscovery(row({ metadata: { verification_status: status } }));
      expect(mapped.is_verified).toBe(true);
      expect(mapped.isVerified).toBe(true);
    }
  });

  it('is false for the weaker verification statuses', () => {
    // The check constraint allows unverified | email_verified | phone_verified |
    // document_verified | fully_verified. Only the last two grant the badge.
    for (const status of ['unverified', 'email_verified', 'phone_verified']) {
      const mapped = mapPublicMapRowToDiscovery(row({ metadata: { verification_status: status } }));
      expect(mapped.is_verified).toBe(false);
    }
  });

  it('PRODUCT RULE: the verified_partner PLAN also grants the badge', () => {
    // Pinned because it ties a public trust signal to a paid plan rather than
    // to verification evidence. If that is not intended, this test is where it
    // surfaces; it is not something the mapper should decide silently.
    const mapped = mapPublicMapRowToDiscovery(
      row({ metadata: { verification_status: 'unverified', plan_type: 'verified_partner' } }),
    );
    expect(mapped.is_verified).toBe(true);
  });

  it('does NOT grant the badge for other paid plans', () => {
    for (const plan of ['pro', 'enterprise', 'os', 'verified', 'free']) {
      const mapped = mapPublicMapRowToDiscovery(
        row({ metadata: { verification_status: 'unverified', plan_type: plan } }),
      );
      expect(mapped.is_verified, `plan ${plan} granted the badge`).toBe(false);
    }
  });

  it('honors the server-computed verified boolean, strictly', () => {
    expect(mapPublicMapRowToDiscovery(row({ metadata: { verified: true } })).is_verified).toBe(
      true,
    );
    for (const value of ['true', 1, 'yes', {}, []]) {
      const mapped = mapPublicMapRowToDiscovery(row({ metadata: { verified: value } }));
      expect(mapped.is_verified, `verified ${JSON.stringify(value)} granted the badge`).toBe(false);
    }
  });

  it('is false, never undefined, when metadata is missing entirely', () => {
    expect(mapPublicMapRowToDiscovery(row({ metadata: null })).is_verified).toBe(false);
  });

  it('exposes verification_status verbatim for the earned-only card marks', () => {
    expect(
      mapPublicMapRowToDiscovery(row({ metadata: { verification_status: 'document_verified' } }))
        .verification_status,
    ).toBe('document_verified');
    expect(mapPublicMapRowToDiscovery(row({ metadata: {} })).verification_status).toBeUndefined();
  });
});

describe('display name — never blank in front of a donor', () => {
  it('uses the item title', () => {
    expect(mapPublicMapRowToDiscovery(row({ title: 'Item Title' })).name).toBe('Item Title');
  });

  it('falls back to a generic label rather than rendering an empty name', () => {
    expect(mapPublicMapRowToDiscovery(row({ title: null })).name).toBe('Community organization');
    expect(mapPublicMapRowToDiscovery(row({ title: '   ' })).name).toBe('Community organization');
  });
});

describe('description', () => {
  it('is the item summary, or null — the projection carries no org description', () => {
    expect(mapPublicMapRowToDiscovery(row({ summary: 'Item summary' })).description).toBe(
      'Item summary',
    );
    expect(mapPublicMapRowToDiscovery(row({ summary: '  ' })).description).toBeNull();
    expect(mapPublicMapRowToDiscovery(row({ summary: null })).description).toBeNull();
  });
});

describe('category', () => {
  // The sync functions write the ORG category on nonprofit_hq and
  // nonprofit_location rows; event/campaign rows carry no category key. The
  // old rule ("non-HQ items read the org join") is now satisfied server-side:
  // the metadata IS that org value.
  it('reads metadata.category for HQ pins', () => {
    expect(
      mapPublicMapRowToDiscovery(
        row({ item_type: 'nonprofit_hq', metadata: { category: 'health' } }),
      ).category,
    ).toBe('health');
  });

  it('reads metadata.category for location pins (trigger writes the org category)', () => {
    expect(
      mapPublicMapRowToDiscovery(
        row({ item_type: 'nonprofit_location', metadata: { category: 'education' } }),
      ).category,
    ).toBe('education');
  });

  it('is null when the row carries none (events, campaigns, un-backfilled rows)', () => {
    expect(
      mapPublicMapRowToDiscovery(row({ item_type: 'event', metadata: {} })).category,
    ).toBeNull();
    expect(mapPublicMapRowToDiscovery(row({ metadata: { category: '  ' } })).category).toBeNull();
  });
});

describe('T1 glance fields off the pin row', () => {
  it('maps city/state/country and trims empties to absent', () => {
    const mapped = mapPublicMapRowToDiscovery(
      row({ metadata: { city: 'San Jose', state: 'CA', country: 'US' } }),
    );
    expect(mapped.city).toBe('San Jose');
    expect(mapped.state).toBe('CA');
    expect(mapped.country).toBe('US');
    const empty = mapPublicMapRowToDiscovery(row({ metadata: { city: ' ', state: '' } }));
    expect(empty.city).toBeUndefined();
    expect(empty.state).toBeUndefined();
  });

  it('maps operating_scale and estimated_budget_tier for tier caps and the size filter', () => {
    const mapped = mapPublicMapRowToDiscovery(
      row({ metadata: { operating_scale: 'national', estimated_budget_tier: 'small' } }),
    );
    expect(mapped.operating_scale).toBe('national');
    expect(mapped.estimated_budget_tier).toBe('small');
  });

  it('serves the logo from the row and applies the shared logo QC blocklist', () => {
    expect(
      mapPublicMapRowToDiscovery(row({ metadata: { logo_url: 'https://example.org/logo.png' } }))
        .logoUrl,
    ).toBe('https://example.org/logo.png');
    // A scraped social icon is rejected exactly as the legacy feed rejects it.
    const blocked = mapPublicMapRowToDiscovery(
      row({ metadata: { logo_url: 'https://static.xx.fbcdn.net/rsrc.php/icon.png' } }),
    );
    expect(blocked.logoUrl).toBeUndefined();
    expect(blocked.logo_url).toBeUndefined();
  });

  it('derives is_priority from the projection sort_priority', () => {
    expect(mapPublicMapRowToDiscovery(row({ sort_priority: 1 })).is_priority).toBe(true);
    expect(mapPublicMapRowToDiscovery(row({ sort_priority: 0 })).is_priority).toBe(false);
  });

  it('passes last_activity_at through for the activity pulse', () => {
    expect(
      mapPublicMapRowToDiscovery(row({ last_activity_at: '2026-08-11T12:00:00Z' })).lastActivityAt,
    ).toBe('2026-08-11T12:00:00Z');
    expect(mapPublicMapRowToDiscovery(row({})).lastActivityAt).toBeNull();
  });

  it('routes profile clicks by nonprofit_id (the T2 key), not the row id', () => {
    const mapped = mapPublicMapRowToDiscovery(row({ id: 'row-9', nonprofit_id: 'np-42' }));
    expect(mapped.id).toBe('row-9');
    expect(mapped.profileRouteNonprofitId).toBe('np-42');
  });
});

describe('campaign items', () => {
  it('attaches a live campaign entry for campaign rows', () => {
    const mapped = mapPublicMapRowToDiscovery(
      row({ item_type: 'campaign', source_id: 'cmp-9', title: 'Winter Drive' }),
    );
    expect(mapped.live_campaigns).toEqual([{ id: 'cmp-9', name: 'Winter Drive' }]);
  });

  it('leaves live_campaigns undefined for non-campaign rows', () => {
    expect(
      mapPublicMapRowToDiscovery(row({ item_type: 'nonprofit_hq' })).live_campaigns,
    ).toBeUndefined();
  });
});

describe('coordinates', () => {
  it('exposes latitude/longitude both individually and as a [lat, lng] pair', () => {
    const mapped = mapPublicMapRowToDiscovery(row({ latitude: 12.5, longitude: -70.25 }));
    expect(mapped.latitude).toBe(12.5);
    expect(mapped.longitude).toBe(-70.25);
    expect(mapped.coordinates).toEqual([12.5, -70.25]);
  });

  it('keeps the pair in [lat, lng] order, not the GeoJSON [lng, lat]', () => {
    const mapped = mapPublicMapRowToDiscovery(row({ latitude: 1, longitude: 2 }));
    expect(mapped.coordinates?.[0]).toBe(mapped.latitude);
    expect(mapped.coordinates?.[1]).toBe(mapped.longitude);
  });
});

describe('mapPublicMapRowsToDiscovery', () => {
  it('maps every row and preserves order', () => {
    const mapped = mapPublicMapRowsToDiscovery([
      row({ id: 'a', title: 'A' }),
      row({ id: 'b', title: 'B' }),
    ]);
    expect(mapped.map((m) => m.id)).toEqual(['a', 'b']);
    expect(mapped.map((m) => m.name)).toEqual(['A', 'B']);
  });

  it('returns an empty array for no rows', () => {
    expect(mapPublicMapRowsToDiscovery([])).toEqual([]);
  });

  it('does not throw on a row synced before the glance migration (bare metadata)', () => {
    expect(() => mapPublicMapRowsToDiscovery([row({ metadata: null })])).not.toThrow();
  });
});
