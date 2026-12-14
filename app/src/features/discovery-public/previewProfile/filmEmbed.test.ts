import { describe, it, expect } from 'vitest';
import { isEmbeddableFilmUrl, filmThumbnail, resolveFilmEmbed } from './filmEmbed';

describe('resolveFilmEmbed', () => {
  it('resolves every YouTube share form the button produces', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/live/dQw4w9WgXcQ',
      'https://www.youtube.com/watch?list=PL123&v=dQw4w9WgXcQ',
    ]) {
      expect(resolveFilmEmbed(url)?.id, url).toBe('dQw4w9WgXcQ');
    }
  });

  it('resolves Vimeo, which used to render as no film at all', () => {
    expect(resolveFilmEmbed('https://vimeo.com/123456789')?.id).toBe('123456789');
    expect(resolveFilmEmbed('https://vimeo.com/video/123456789')?.id).toBe('123456789');
    expect(resolveFilmEmbed('https://vimeo.com/channels/staffpicks/123456789')?.id).toBe(
      '123456789',
    );
    expect(resolveFilmEmbed('https://vimeo.com/showcase/7654321/video/123456789')?.id).toBe(
      '123456789',
    );
  });

  it('carries an unlisted Vimeo hash into the player url, or the film 404s', () => {
    const embed = resolveFilmEmbed('https://vimeo.com/123456789/a1b2c3d4e5');
    expect(embed?.embedUrl).toContain('h=a1b2c3d4e5');
  });

  it('embeds from hosts the CSP frame-src actually allows', () => {
    // youtube-nocookie.com is absent from frame-src, so an embed pointed there
    // is blocked by our own policy and the play control silently does nothing.
    const yt = resolveFilmEmbed('https://youtu.be/dQw4w9WgXcQ')!;
    expect(yt.embedUrl.startsWith('https://www.youtube.com/embed/')).toBe(true);
    expect(yt.embedUrl).not.toContain('nocookie');
    const vimeo = resolveFilmEmbed('https://vimeo.com/123456789')!;
    expect(vimeo.embedUrl.startsWith('https://player.vimeo.com/video/')).toBe(true);
  });

  it('offers a poster only where one exists without a round trip', () => {
    expect(filmThumbnail('https://youtu.be/dQw4w9WgXcQ')).toBe(
      'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
    // connect-src does not allow vimeo.com/api, so there is honestly no still.
    expect(filmThumbnail('https://vimeo.com/123456789')).toBeNull();
  });

  it('refuses anything that is not an embeddable film', () => {
    for (const url of ['', '   ', null, undefined, 'https://example.org/video.mp4', 'not a url']) {
      expect(isEmbeddableFilmUrl(url as string | null)).toBe(false);
    }
  });
});
