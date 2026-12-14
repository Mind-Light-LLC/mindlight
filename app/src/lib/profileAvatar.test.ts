import { describe, expect, it } from 'vitest';
import {
  canonicalUserAvatarStoragePath,
  resolveProfileAvatarSrc,
  resolveStoredProfileAvatarUrl,
  withAvatarCacheBust,
} from './profileAvatar';

describe('profileAvatar helpers', () => {
  it('builds canonical lowercase storage paths and cache-busted URLs', () => {
    expect(canonicalUserAvatarStoragePath('  USER-AbC-123 ')).toBe('user-abc-123/profile.webp');
    expect(withAvatarCacheBust('https://cdn.example/u/profile.webp?v=1#frag', 42)).toBe(
      'https://cdn.example/u/profile.webp?v=42',
    );
    expect(withAvatarCacheBust('', 42)).toBe('');
  });

  it('resolves stored profile avatar URL from avatarUrl, metadata.avatar_url, then metadata.picture', () => {
    expect(
      resolveStoredProfileAvatarUrl({
        avatarUrl: ' https://cdn.example/stored.webp ',
        metadata: {
          avatar_url: 'https://cdn.example/meta.png',
          picture: 'https://lh3.googleusercontent.com/pic',
        },
      }),
    ).toBe('https://cdn.example/stored.webp');

    expect(
      resolveStoredProfileAvatarUrl({
        avatarUrl: '   ',
        metadata: {
          avatar_url: ' https://cdn.example/meta.png ',
          picture: 'https://lh3.googleusercontent.com/pic',
        },
      }),
    ).toBe('https://cdn.example/meta.png');

    expect(
      resolveStoredProfileAvatarUrl({
        avatarUrl: null,
        metadata: { picture: ' https://lh3.googleusercontent.com/pic ' },
      }),
    ).toBe('https://lh3.googleusercontent.com/pic');

    expect(resolveStoredProfileAvatarUrl({ avatarUrl: '', metadata: {} })).toBeNull();
  });

  it('falls back to initials placeholder only when neither stored avatarUrl nor OAuth metadata has a photo', () => {
    expect(
      resolveProfileAvatarSrc({
        avatarUrl: null,
        metadata: { picture: 'https://lh3.googleusercontent.com/oauth-pic' },
        fullName: 'Maya Ortiz',
        email: 'maya@example.org',
      }),
    ).toBe('https://lh3.googleusercontent.com/oauth-pic');

    const fallback = resolveProfileAvatarSrc({
      avatarUrl: '',
      metadata: { full_name: 'Maya Ortiz' },
      email: 'maya@example.org',
    });
    expect(fallback).toContain('seed=Maya+Ortiz');
  });
});
