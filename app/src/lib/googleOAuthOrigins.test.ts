import { describe, expect, it } from 'vitest';
import {
  hostVariants,
  isTrustedAppMessageOrigin,
  resolveGoogleOAuthPostMessageTarget,
} from './googleOAuthOrigins';

describe('googleOAuthOrigins', () => {
  it('hostVariants includes bare and www forms', () => {
    expect(hostVariants('www.example.com').has('example.com')).toBe(true);
    expect(hostVariants('example.com').has('www.example.com')).toBe(true);
  });

  it('isTrustedAppMessageOrigin accepts www/apex pairs', () => {
    expect(
      isTrustedAppMessageOrigin('https://www.mindlight.studio', 'https://mindlight.studio'),
    ).toBe(true);
    expect(
      isTrustedAppMessageOrigin('https://mindlight.studio', 'https://www.mindlight.studio'),
    ).toBe(true);
  });

  it('accepts an aws opener when the callback is the canonical host', () => {
    expect(
      isTrustedAppMessageOrigin('https://aws.mindlight.studio', 'https://mindlight.studio'),
    ).toBe(true);
    const state = encodeURIComponent(
      JSON.stringify({ post_message_target_origin: 'https://aws.mindlight.studio' }),
    );
    expect(resolveGoogleOAuthPostMessageTarget('https://mindlight.studio', state)).toBe(
      'https://aws.mindlight.studio',
    );
  });

  it('isTrustedAppMessageOrigin rejects other hosts', () => {
    expect(isTrustedAppMessageOrigin('https://evil.test', 'https://mindlight.studio')).toBe(false);
  });

  it('resolveGoogleOAuthPostMessageTarget uses state when host matches callback', () => {
    const state = encodeURIComponent(
      JSON.stringify({
        nonprofit_id: 'x',
        post_message_target_origin: 'https://www.mindlight.studio',
      }),
    );
    expect(resolveGoogleOAuthPostMessageTarget('https://mindlight.studio', state)).toBe(
      'https://www.mindlight.studio',
    );
  });

  it('resolveGoogleOAuthPostMessageTarget ignores state for foreign host', () => {
    const state = encodeURIComponent(
      JSON.stringify({
        nonprofit_id: 'x',
        post_message_target_origin: 'https://evil.test',
      }),
    );
    expect(resolveGoogleOAuthPostMessageTarget('https://mindlight.studio', state)).toBe(
      'https://mindlight.studio',
    );
  });
});
