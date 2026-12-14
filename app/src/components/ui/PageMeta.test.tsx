/**
 * The prerender reads window.__ROUTE_META__ to write each snapshot's <head>.
 * RouteMetaProvider publishes a fallback for every route before the page mounts
 * and again on every shell re-render, above the routes; these cases pin that a
 * page's own record survives that, and that navigation still replaces it.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import PageMeta from './PageMeta';
import type { RouteMetaRecord } from '@lib/routeMetaChannel';

type MetaWindow = { __ROUTE_META__?: RouteMetaRecord };
const win = () => window as unknown as MetaWindow;

const record = (overrides: Partial<RouteMetaRecord> = {}): Omit<RouteMetaRecord, 'route'> => ({
  title: 'Mind Light',
  description: 'The operating system for nonprofit organizations.',
  canonical: 'https://www.mindlight.studio/nonprofit/rivertown-youth-collective',
  ogImage: 'https://www.mindlight.studio/og-image.png',
  noindex: false,
  schemas: [],
  fallback: true,
  ...overrides,
});

const ORG = record({
  title: 'Rivertown Youth Collective | Mind Light',
  schemas: [{ '@type': 'NGO', name: 'Rivertown Youth Collective' }],
  fallback: false,
});

describe('PageMeta', () => {
  beforeEach(() => {
    delete win().__ROUTE_META__;
    window.history.replaceState({}, '', '/nonprofit/rivertown-youth-collective');
  });

  it('a page-level PageMeta survives a later fallback render on the same route', () => {
    const shell = (
      <HelmetProvider>
        <PageMeta
          title="Mind Light"
          description="d"
          path="/nonprofit/rivertown-youth-collective"
          fallback
        />
      </HelmetProvider>
    );
    const { rerender } = render(shell);
    expect(win().__ROUTE_META__?.fallback).toBe(true);

    rerender(
      <HelmetProvider>
        <PageMeta
          title="Rivertown Youth Collective"
          description="Every kid deserves a stage."
          path="/nonprofit/rivertown-youth-collective"
          jsonLd={{ '@type': 'NGO', name: 'Rivertown Youth Collective' }}
        />
      </HelmetProvider>,
    );
    expect(win().__ROUTE_META__?.title).toBe('Rivertown Youth Collective | Mind Light');

    // The shell renders its fallback again (an AppShell re-render).
    rerender(shell);
    expect(win().__ROUTE_META__?.title).toBe('Rivertown Youth Collective | Mind Light');
    expect(win().__ROUTE_META__?.schemas.some((s) => s['@type'] === 'NGO')).toBe(true);
    expect(win().__ROUTE_META__?.route).toBe('/nonprofit/rivertown-youth-collective');
  });

  it('stamps the record with the current location, not the canonical path', () => {
    render(
      <HelmetProvider>
        <PageMeta title="Rivertown Youth Collective" description="d" path="/nonprofit/rivertown" />
      </HelmetProvider>,
    );
    expect(win().__ROUTE_META__?.route).toBe('/nonprofit/rivertown-youth-collective');
    expect(win().__ROUTE_META__?.canonical).toBe(
      'https://www.mindlight.studio/nonprofit/rivertown',
    );
  });

  it('renders 1200x630 Open Graph and Twitter image tags for the default brand card', async () => {
    render(
      <HelmetProvider>
        <PageMeta title="Mind Light" description="Governed workspace" path="/" />
      </HelmetProvider>,
    );

    await waitFor(() => {
      expect(
        document.head.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      ).toMatch(/^https:\/\/www\.mindlight\.studio\/.*og-image.*\.png$/);
    });
    const resolvedUrl = document.head
      .querySelector('meta[property="og:image"]')
      ?.getAttribute('content');
    expect(win().__ROUTE_META__?.ogImage).toBe(resolvedUrl);
    expect(
      document.head.querySelector('meta[property="og:image:type"]')?.getAttribute('content'),
    ).toBe('image/png');
    expect(
      document.head.querySelector('meta[property="og:image:width"]')?.getAttribute('content'),
    ).toBe('1200');
    expect(
      document.head.querySelector('meta[property="og:image:height"]')?.getAttribute('content'),
    ).toBe('630');
    expect(
      document.head.querySelector('meta[property="og:image:alt"]')?.getAttribute('content'),
    ).toBe('Mind Light');
    expect(document.head.querySelector('meta[name="twitter:image"]')?.getAttribute('content')).toBe(
      resolvedUrl,
    );
  });

  it('omits default 1200x630 dimensions when a custom Open Graph image is supplied', async () => {
    render(
      <HelmetProvider>
        <PageMeta
          title="Custom Card"
          description="Custom social preview"
          path="/about"
          image="https://www.mindlight.studio/images/custom-share.jpg"
        />
      </HelmetProvider>,
    );

    await waitFor(() => {
      expect(
        document.head.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      ).toBe('https://www.mindlight.studio/images/custom-share.jpg');
    });
    expect(document.head.querySelector('meta[property="og:image:width"]')).toBeNull();
    expect(document.head.querySelector('meta[property="og:image:height"]')).toBeNull();
  });
});
