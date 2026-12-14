/**
 * These build the URLs a nonprofit pastes into its own site, emails, and embed
 * snippets to collect money. A wrong origin sends donors somewhere that is not
 * us; a mis-encoded id sends them to a broken or (worse) attacker-chosen page.
 * The mindlight.studio origin is a standing non-negotiable, so it is pinned.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildCampaignEntitySig,
  buildEmbedIframeSnippet,
  buildHostedGivingUrl,
  publicGivingCanonicalOrigin,
} from './hostedGivingUrls';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('publicGivingCanonicalOrigin', () => {
  it('defaults to the production mindlight.studio origin', () => {
    expect(publicGivingCanonicalOrigin()).toBe('https://mindlight.studio');
  });

  it('never resolves to a .org or .com variant of the brand', () => {
    // Standing domain rule: mindlight.studio only, for live links and email.
    const origin = publicGivingCanonicalOrigin();
    expect(origin).not.toMatch(/mindlight\.(org|com)/i);
  });

  it('honours a valid staging override and strips its trailing slash', () => {
    vi.stubEnv('VITE_PUBLIC_GIVING_SITE_ORIGIN', 'https://staging.mindlight.studio/');
    expect(publicGivingCanonicalOrigin()).toBe('https://staging.mindlight.studio');
  });

  it('ignores an override that is not an http(s) URL rather than emitting a broken origin', () => {
    for (const bad of ['mindlight.studio', 'javascript:alert(1)', 'ftp://x', '', '   ']) {
      vi.stubEnv('VITE_PUBLIC_GIVING_SITE_ORIGIN', bad);
      expect(publicGivingCanonicalOrigin(), `accepted ${bad}`).toBe('https://mindlight.studio');
    }
  });
});

describe('buildHostedGivingUrl', () => {
  it('builds the canonical /donate/:nonprofit/:campaign path', () => {
    expect(buildHostedGivingUrl('np_1', 'cmp_2')).toBe(
      'https://mindlight.studio/donate/np_1/cmp_2',
    );
  });

  it('adds embed=1 only when embed is requested', () => {
    expect(buildHostedGivingUrl('np_1', 'cmp_2', { embed: true })).toContain('embed=1');
    expect(buildHostedGivingUrl('np_1', 'cmp_2', { embed: false })).not.toContain('embed');
    expect(buildHostedGivingUrl('np_1', 'cmp_2')).not.toContain('embed');
  });

  it('adds layout only when a truthy layout is given', () => {
    expect(buildHostedGivingUrl('np_1', 'cmp_2', { layout: 'compact' })).toContain(
      'layout=compact',
    );
    expect(buildHostedGivingUrl('np_1', 'cmp_2', { layout: null })).not.toContain('layout');
    expect(buildHostedGivingUrl('np_1', 'cmp_2', { layout: '' })).not.toContain('layout');
  });

  it('percent-encodes ids so a crafted id cannot escape the donate path', () => {
    const url = buildHostedGivingUrl('../../admin', 'cmp/../x');
    expect(url.startsWith('https://mindlight.studio/donate/')).toBe(true);
    expect(url).not.toContain('/admin');
    expect(url).toContain('%2F');
  });

  it('encodes spaces and query-breaking characters in ids', () => {
    const url = buildHostedGivingUrl('np 1', 'cmp?a=b&c=d');
    expect(url).toContain('np%201');
    expect(new URL(url).pathname).toContain('cmp%3Fa%3Db%26c%3Dd');
    // The crafted "&c=d" must not become a real query parameter.
    expect(new URL(url).searchParams.get('c')).toBeNull();
  });

  it('always produces a parseable absolute URL on the canonical host', () => {
    for (const [np, cmp] of [
      ['np_1', 'cmp_1'],
      ['🎉', 'ünïcode'],
      ['a'.repeat(200), 'b'.repeat(200)],
    ]) {
      const parsed = new URL(buildHostedGivingUrl(np, cmp));
      expect(parsed.protocol).toBe('https:');
      expect(parsed.host).toBe('mindlight.studio');
    }
  });
});

describe('buildEmbedIframeSnippet', () => {
  it('embeds the hosted embed URL', () => {
    const snippet = buildEmbedIframeSnippet('np_1', 'cmp_2');
    expect(snippet).toContain(buildHostedGivingUrl('np_1', 'cmp_2', { embed: true }));
    expect(snippet).toContain('embed=1');
  });

  it('is a single self-contained iframe tag with a title for accessibility', () => {
    const snippet = buildEmbedIframeSnippet('np_1', 'cmp_2');
    expect(snippet.startsWith('<iframe')).toBe(true);
    expect(snippet.trim().endsWith('</iframe>')).toBe(true);
    expect(snippet).toMatch(/title="[^"]+"/);
  });

  it('does not let a crafted id break out of the src attribute and inject markup', () => {
    const snippet = buildEmbedIframeSnippet('np" onload="alert(1)', 'cmp');
    expect(snippet).not.toContain('onload="alert(1)"');
    // The quote is encoded by URL building, so the src attribute stays intact.
    expect(snippet.match(/src="/g)).toHaveLength(1);
  });
});

describe('buildCampaignEntitySig', () => {
  it('is order-independent, so reordering entities does not look like a change', () => {
    const a = buildCampaignEntitySig([{ entity_id: 'b' }, { entity_id: 'a' }]);
    const b = buildCampaignEntitySig([{ entity_id: 'a' }, { entity_id: 'b' }]);
    expect(a).toBe(b);
    expect(a).toBe('a|b');
  });

  it("does not mutate the caller's array", () => {
    const input = [{ entity_id: 'b' }, { entity_id: 'a' }];
    buildCampaignEntitySig(input);
    expect(input.map((e) => e.entity_id)).toEqual(['b', 'a']);
  });

  it('returns an empty signature for no entities', () => {
    expect(buildCampaignEntitySig([])).toBe('');
  });

  it('distinguishes different entity sets', () => {
    expect(buildCampaignEntitySig([{ entity_id: 'a' }])).not.toBe(
      buildCampaignEntitySig([{ entity_id: 'a' }, { entity_id: 'b' }]),
    );
  });

  it('caps the signature at 240 characters so it stays index-safe', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ entity_id: `entity-${i}` }));
    expect(buildCampaignEntitySig(many).length).toBeLessThanOrEqual(240);
  });
});
