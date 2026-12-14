import { describe, expect, it } from 'vitest';
import SEO_CONFIG from '@config/seo';
import { SITE, resolvePageMeta } from './pageMetaRecord';

describe('resolvePageMeta', () => {
  it('resolves the homepage browser tab title to Mind Light without a tagline suffix', () => {
    const homeConfig = SEO_CONFIG['/'];
    const resolved = resolvePageMeta({
      title: homeConfig.title,
      description: homeConfig.description,
      path: '/',
      type: homeConfig.type,
      features: homeConfig.features,
    });

    expect(resolved.title).toBe('Mind Light');
    expect(resolved.title.toLowerCase()).not.toContain('operating system');

    const appSchema = resolved.schemas.find((s) => s['@type'] === 'SoftwareApplication');
    expect(appSchema).toBeDefined();
    expect(appSchema?.name).toBe(SITE.name);
  });

  it('formats inner product routes with the Mind Light suffix and clean SoftwareApplication name', () => {
    const mapConfig = SEO_CONFIG['/map'];
    const resolved = resolvePageMeta({
      title: mapConfig.title,
      description: mapConfig.description,
      path: '/map',
      type: mapConfig.type,
      features: mapConfig.features,
    });

    expect(resolved.title).toBe('Nonprofit Discovery Map | Mind Light');
    const appSchema = resolved.schemas.find((s) => s['@type'] === 'SoftwareApplication');
    expect(appSchema?.name).toBe('Mind Light - Nonprofit Discovery Map');
  });
});
