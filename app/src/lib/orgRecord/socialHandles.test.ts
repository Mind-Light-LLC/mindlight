import { describe, expect, it } from 'vitest';
import {
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_LABELS,
  SOCIAL_PLATFORM_PROPERTIES,
  normalizeSocialHandle,
  type NormalizedSocialHandle,
  type SocialPlatform,
} from './socialHandles';

describe('socialHandles', () => {
  it('normalizes all 9 Wikidata social platforms and rejects reserved or mismatched URLs', () => {
    const p: SocialPlatform = 'x';
    const x: NormalizedSocialHandle | null = normalizeSocialHandle(
      p,
      'https://twitter.com/@MindLight?s=20',
    );
    expect(SOCIAL_PLATFORMS).toHaveLength(9);
    expect(SOCIAL_PLATFORM_LABELS.x).toBe('X (Twitter)');
    expect(SOCIAL_PLATFORM_PROPERTIES.x).toBe('P2002');
    expect(x?.url).toBe('https://x.com/MindLight');
    expect(
      normalizeSocialHandle('instagram', 'https://instagram.com/mindlight/?hl=en')?.identifier,
    ).toBe('mindlight');
    expect(
      normalizeSocialHandle('facebook', 'https://facebook.com/pg/mindlight/about')?.identifier,
    ).toBe('mindlight');
    expect(normalizeSocialHandle('youtube', 'https://youtube.com/@mindlight')?.identifier).toBe(
      'mindlight',
    );
    expect(normalizeSocialHandle('linkedin', 'https://linkedin.com/company/mindlight/')?.url).toBe(
      'https://www.linkedin.com/company/mindlight',
    );
    expect(normalizeSocialHandle('bluesky', '@mindlight.bsky.social')?.identifier).toBe(
      'mindlight.bsky.social',
    );
    expect(normalizeSocialHandle('tiktok', '@mindlight')?.url).toBe(
      'https://www.tiktok.com/@mindlight',
    );
    expect(normalizeSocialHandle('threads', 'https://www.threads.net/@mindlight')?.identifier).toBe(
      'mindlight',
    );
    expect(
      normalizeSocialHandle('mastodon', 'https://mastodon.social/@mindlight')?.identifier,
    ).toBe('mindlight@mastodon.social');
    expect(normalizeSocialHandle('x', 'https://x.com/intent/tweet')).toBeNull();
    expect(normalizeSocialHandle('instagram', 'https://x.com/mindlight')).toBeNull();
  });
});
