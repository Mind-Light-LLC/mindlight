import { describe, expect, it } from 'vitest';
import {
  legibleAccent,
  onAccentText,
  resolveGivingStatus,
  resolvePreviewModel,
  resolvePurposeLine,
  resolveSocialLinks,
  youTubeId,
  youTubeThumbnail,
} from './previewProfileModel';

describe('org-written links on the public profile', () => {
  // website_url and the social columns are writable by anon through nonprofits_public
  // (MAP-1) and by any pending claimant, so each is a link only as real http(s).
  it('drops a script website and keeps a real one exactly as stored', () => {
    expect(resolvePreviewModel({ website_url: 'javascript:alert(1)' }).websiteUrl).toBeNull();
    expect(resolvePreviewModel({ website_url: 'https://example.org' }).websiteUrl).toBe(
      'https://example.org',
    );
  });

  it('drops a script social link and keeps the real ones', () => {
    const links = resolveSocialLinks({
      facebook_url: 'javascript:alert(1)',
      instagram_url: 'https://instagram.com/example',
      twitter_url: 'data:text/html,<script>alert(1)</script>',
    });
    expect(links.map((link) => link.url)).toEqual(['https://instagram.com/example']);
  });
});

describe('resolveGivingStatus', () => {
  it('treats an unclaimed listing as unverified and not donatable (the All Peoples case)', () => {
    const s = resolveGivingStatus({
      verification_status: 'unverified',
      owner_id: null,
      charges_enabled: false,
    });
    expect(s.state).toBe('unverified');
    expect(s.canDonate).toBe(false);
  });

  it('treats a claimed-but-unverified org as not donatable', () => {
    const s = resolveGivingStatus({
      verification_status: 'unverified',
      owner_id: 'user-1',
      charges_enabled: true,
    });
    expect(s.state).toBe('claimed');
    expect(s.canDonate).toBe(false);
  });

  it('only unlocks giving when verified AND charges are live', () => {
    const live = resolveGivingStatus({
      verification_status: 'document_verified',
      owner_id: 'user-1',
      charges_enabled: true,
    });
    expect(live.state).toBe('verified');
    expect(live.canDonate).toBe(true);

    const fully = resolveGivingStatus({
      verification_status: 'fully_verified',
      owner_id: 'user-1',
      charges_enabled: true,
    });
    expect(fully.state).toBe('verified');
    expect(fully.canDonate).toBe(true);

    const noCharges = resolveGivingStatus({
      verification_status: 'document_verified',
      owner_id: 'user-1',
      charges_enabled: false,
    });
    expect(noCharges.state).toBe('verified');
    expect(noCharges.canDonate).toBe(false);
  });

  it('matches the server gate exactly: statuses outside the schema never unlock', () => {
    // Regression: the client used to check for a plain 'verified' value, which
    // the nonprofits check constraint does not even allow, so the donate path
    // could never open. The client list must mirror
    // supabase/functions/_shared/donationEligibility.ts.
    const s = resolveGivingStatus({
      verification_status: 'verified',
      owner_id: 'user-1',
      charges_enabled: true,
    });
    expect(s.state).not.toBe('verified');
    expect(s.canDonate).toBe(false);

    const email = resolveGivingStatus({
      verification_status: 'email_verified',
      owner_id: 'user-1',
      charges_enabled: true,
    });
    expect(email.canDonate).toBe(false);
  });

  it('respects an explicit allow_donations=false even when verified', () => {
    const s = resolveGivingStatus({
      verification_status: 'fully_verified',
      owner_id: 'user-1',
      charges_enabled: true,
      allow_donations: false,
    });
    expect(s.canDonate).toBe(false);
  });

  it('gives an unclaimed listing the exact sentence the donate control shows', () => {
    // This string is the donate control's tooltip, so it is the whole of what a
    // visitor is told about why they cannot give. Pinned verbatim.
    const s = resolveGivingStatus({ verification_status: 'unverified', owner_id: null });
    expect(s.gateNote).toBe(
      'This organization is unclaimed. Come back when this organization can actually be donated to.',
    );
  });

  it('never tells the visitor of a CLAIMED org that the org is unclaimed', () => {
    // The unclaimed sentence is state-specific. A claimed-but-unverified org
    // reaching for it would be a false statement at the point of action.
    const claimed = resolveGivingStatus({
      verification_status: 'unverified',
      owner_id: 'user-1',
    });
    expect(claimed.state).toBe('claimed');
    expect(claimed.gateNote).not.toContain('unclaimed');
    expect(claimed.gateNote).toBe('Giving opens once Mind Light verifies this organization.');
  });

  it('no longer carries the retired pre-claim policy sentence in any state', () => {
    const states = [
      resolveGivingStatus({ verification_status: 'unverified', owner_id: null }),
      resolveGivingStatus({ verification_status: 'unverified', owner_id: 'u' }),
      resolveGivingStatus({
        verification_status: 'fully_verified',
        owner_id: 'u',
        charges_enabled: true,
      }),
    ];
    for (const s of states) {
      expect(s.gateNote).not.toContain('We never take money for an organization before then');
    }
  });

  it('keeps the verification pill honest for an unclaimed listing', () => {
    // The gate note moved to the donate control. The pill did NOT move, and an
    // unclaimed org must still say so on its face.
    const s = resolveGivingStatus({ verification_status: 'unverified', owner_id: null });
    expect(s.pillLabel).toBe('Unverified listing');
    expect(s.canDonate).toBe(false);
  });
});

describe('resolvePurposeLine', () => {
  it('prefers the organization’s own words over a compiled summary', () => {
    const p = resolvePurposeLine({
      mission_statement: 'We house families in need.',
      description: 'A housing nonprofit.',
    });
    expect(p.text).toBe('We house families in need.');
  });

  it('falls back through tagline, description and issue', () => {
    expect(resolvePurposeLine({ tagline: 'Homes first.' }).text).toBe('Homes first.');
    expect(resolvePurposeLine({ description: 'A housing nonprofit.' }).text).toBe(
      'A housing nonprofit.',
    );
    expect(resolvePurposeLine({ issue: 'A community center serving South LA.' }).text).toBe(
      'A community center serving South LA.',
    );
  });

  it('carries no provenance label at all', () => {
    // Both labels were removed on 2026-08-12. This asserts the SHAPE, so a
    // future change that reinstates one has to come back through this test.
    const compiled = resolvePurposeLine({ issue: 'A community center serving South LA.' });
    const authored = resolvePurposeLine({ mission_statement: 'We house families in need.' });
    expect(Object.keys(compiled)).toEqual(['text']);
    expect(Object.keys(authored)).toEqual(['text']);
    expect(JSON.stringify([compiled, authored])).not.toContain('compiled from public sources');
  });

  it('truncates long copy on a word boundary with an ellipsis', () => {
    const long = `${'word '.repeat(80)}end`;
    const p = resolvePurposeLine({ description: long });
    expect(p.text.length).toBeLessThanOrEqual(241);
    expect(p.text.endsWith('…')).toBe(true);
  });

  it('returns empty when there is nothing to show', () => {
    expect(resolvePurposeLine({}).text).toBe('');
  });
});

describe('accent helpers', () => {
  it('picks dark text on a light accent and white text on a dark accent', () => {
    expect(onAccentText('#E3B23C')).toBe('#201803');
    expect(onAccentText('#1E3A8A')).toBe('#ffffff');
  });

  it('lifts a dark accent for legibility but leaves a light one unchanged', () => {
    expect(legibleAccent('#E3B23C')).toBe('#E3B23C');
    expect(legibleAccent('#1E3A8A')).not.toBe('#1E3A8A');
  });
});

describe('youTubeThumbnail', () => {
  it('extracts a thumbnail from common YouTube url shapes', () => {
    expect(youTubeThumbnail('https://www.youtube.com/watch?v=PJaC9n3i1Nw')).toBe(
      'https://img.youtube.com/vi/PJaC9n3i1Nw/hqdefault.jpg',
    );
    expect(youTubeThumbnail('https://youtu.be/PJaC9n3i1Nw')).toBe(
      'https://img.youtube.com/vi/PJaC9n3i1Nw/hqdefault.jpg',
    );
  });

  it('returns null for a non-YouTube or missing url', () => {
    expect(youTubeThumbnail('https://vimeo.com/123')).toBeNull();
    expect(youTubeThumbnail(null)).toBeNull();
  });
});

describe('youTubeId', () => {
  it('reads every url shape the billboard has to handle', () => {
    expect(youTubeId('https://www.youtube.com/watch?v=PJaC9n3i1Nw')).toBe('PJaC9n3i1Nw');
    expect(youTubeId('https://youtu.be/PJaC9n3i1Nw')).toBe('PJaC9n3i1Nw');
    expect(youTubeId('https://www.youtube.com/embed/PJaC9n3i1Nw')).toBe('PJaC9n3i1Nw');
    expect(youTubeId('https://www.youtube.com/shorts/PJaC9n3i1Nw')).toBe('PJaC9n3i1Nw');
  });

  it('returns null for a non-YouTube or missing url', () => {
    expect(youTubeId('https://vimeo.com/123')).toBeNull();
    expect(youTubeId(null)).toBeNull();
    expect(youTubeId(undefined)).toBeNull();
  });

  it('now resolves the shorts form for the thumbnail too', () => {
    // The thumbnail regex did not carry `shorts/` before the two were merged, so
    // an org whose film was a Short got a play control and no poster frame.
    expect(youTubeThumbnail('https://www.youtube.com/shorts/PJaC9n3i1Nw')).toBe(
      'https://img.youtube.com/vi/PJaC9n3i1Nw/hqdefault.jpg',
    );
  });
});
