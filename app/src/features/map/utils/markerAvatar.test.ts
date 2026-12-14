import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDiscoveryCategoryTag } from './categoryTag';
import { getCategoryIconNode } from './categoryIconMarks';
import {
  clusterBadgeLabel,
  getNonprofitInitials,
  isLogoInvisibleOnLightFace,
  markerAvatarSignature,
  mountClusterFaceAvatar,
  mountMarkerAvatar,
  shouldUseCategoryFaceForMarker,
} from './markerAvatar';

/**
 * Stand in for a decoded image by pre-loading the pixels the check will read.
 *
 * jsdom has no real canvas, so `getContext('2d')` is stubbed to replay a fixed RGBA buffer.
 * `fill` describes the image as [r, g, b, a] runs with a pixel count each, which is enough to
 * express "white background with N% dark ink" without drawing anything.
 */
function imageWithPixels(runs: Array<{ rgba: [number, number, number, number]; count: number }>) {
  const total = runs.reduce((n, run) => n + run.count, 0);
  const data = new Uint8ClampedArray(total * 4);
  let i = 0;
  for (const run of runs) {
    for (let n = 0; n < run.count; n += 1) {
      data.set(run.rgba, i);
      i += 4;
    }
  }

  const img = { width: 20, height: 20 } as unknown as HTMLImageElement;
  const originalCreate = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    if (tag !== 'canvas') return originalCreate(tag);
    return {
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage: () => {},
        getImageData: () => ({ data }),
      }),
    } as unknown as HTMLCanvasElement;
  });
  return img;
}

const COIN_CSS = {
  coin: 'coin',
  coinFace: 'face',
  coinFront: 'front',
  coinBack: 'back',
  coinEdge: 'edge',
  coinIcon: 'icon',
  coinGlint: 'glint',
  markerCluster: 'cluster',
  markerClusterBadge: 'badge',
};

describe('isLogoInvisibleOnLightFace', () => {
  const WHITE: [number, number, number, number] = [255, 255, 255, 255];
  const BLACK: [number, number, number, number] = [0, 0, 0, 255];
  const TRANSPARENT: [number, number, number, number] = [255, 255, 255, 0];

  afterEach(() => vi.restoreAllMocks());

  it('keeps a wordmark on a solid white background', () => {
    // The regression this fix exists for. 88% white by area, dark ink, perfectly legible.
    // The old rule swapped it out once 62% of pixels were brighter than 215.
    const img = imageWithPixels([
      { rgba: WHITE, count: 352 },
      { rgba: BLACK, count: 48 },
    ]);
    expect(isLogoInvisibleOnLightFace(img)).toBe(false);
  });

  it('keeps a logo with only a sliver of ink', () => {
    const img = imageWithPixels([
      { rgba: WHITE, count: 380 },
      { rgba: BLACK, count: 20 },
    ]);
    expect(isLogoInvisibleOnLightFace(img)).toBe(false);
  });

  it('swaps a white mark on transparency, which is what the check is for', () => {
    const img = imageWithPixels([
      { rgba: TRANSPARENT, count: 340 },
      { rgba: WHITE, count: 60 },
    ]);
    expect(isLogoInvisibleOnLightFace(img)).toBe(true);
  });

  it('swaps an all-white image', () => {
    expect(isLogoInvisibleOnLightFace(imageWithPixels([{ rgba: WHITE, count: 400 }]))).toBe(true);
  });

  it('keeps a mid-grey mark, which still reads against the face', () => {
    const img = imageWithPixels([
      { rgba: WHITE, count: 360 },
      { rgba: [150, 150, 150, 255], count: 40 },
    ]);
    expect(isLogoInvisibleOnLightFace(img)).toBe(false);
  });

  it('keeps a saturated colour mark even when it is bright', () => {
    // Orange at lum ~170 is well under the ink ceiling. Stars' logo is exactly this shape.
    const img = imageWithPixels([
      { rgba: WHITE, count: 360 },
      { rgba: [240, 140, 20, 255], count: 40 },
    ]);
    expect(isLogoInvisibleOnLightFace(img)).toBe(false);
  });

  it('keeps the logo when there is too little opaque pixel data to judge', () => {
    const img = imageWithPixels([
      { rgba: TRANSPARENT, count: 396 },
      { rgba: WHITE, count: 4 },
    ]);
    expect(isLogoInvisibleOnLightFace(img)).toBe(false);
  });

  it('keeps the logo when the canvas is unavailable', () => {
    const img = { width: 20, height: 20 } as unknown as HTMLImageElement;
    vi.spyOn(document, 'createElement').mockImplementation(
      () => ({ getContext: () => null }) as unknown as HTMLCanvasElement,
    );
    expect(isLogoInvisibleOnLightFace(img)).toBe(false);
  });
});

describe('getDiscoveryCategoryTag', () => {
  it('abbreviates multi-word categories (still used by list/sidebar avatars)', () => {
    expect(getDiscoveryCategoryTag('Education')).toBe('EDUC');
    expect(getDiscoveryCategoryTag('Health & Wellness')).toBe('HW');
    expect(getDiscoveryCategoryTag('Community Services')).toBe('CS');
  });
});

describe('shouldUseCategoryFaceForMarker', () => {
  it('uses the category face when there is no real org logo', () => {
    expect(
      shouldUseCategoryFaceForMarker({
        hasUploadedLogo: false,
        logoUrl: null,
        name: 'Example Org',
      }),
    ).toBe(true);
    expect(
      shouldUseCategoryFaceForMarker({
        hasUploadedLogo: true,
        logoUrl: '/favicon.svg',
        name: 'Mind Light Films',
      }),
    ).toBe(true);
  });

  it('uses the org logo when a real one is uploaded', () => {
    expect(
      shouldUseCategoryFaceForMarker({
        hasUploadedLogo: true,
        logoUrl: 'https://cdn.example.com/acme.png',
        name: 'Acme Foundation',
      }),
    ).toBe(false);
  });
});

describe('getNonprofitInitials', () => {
  it('derives 1-2 letter initials for non-marker surfaces', () => {
    expect(getNonprofitInitials('Mind Light')).toBe('ML');
    expect(getNonprofitInitials('All Peoples Community Center')).toBe('AP');
  });
});

describe('clusterBadgeLabel', () => {
  it('formats the overflow count, hides below 1, and caps at 99+', () => {
    expect(clusterBadgeLabel(0)).toBeNull();
    expect(clusterBadgeLabel(1)).toBe('+1');
    expect(clusterBadgeLabel(12)).toBe('+12');
    expect(clusterBadgeLabel(100)).toBe('99+');
    expect(clusterBadgeLabel(-3)).toBeNull();
    expect(clusterBadgeLabel(Number.NaN)).toBeNull();
  });
});

describe('markerAvatarSignature', () => {
  it('changes when any coin-face input changes (front or back)', () => {
    const base = {
      logoUrl: 'https://cdn.example.com/a.png',
      category: 'Education',
      name: 'Acme Foundation',
      hasUploadedLogo: true,
    };
    const signature = markerAvatarSignature(base);
    expect(markerAvatarSignature({ ...base })).toBe(signature);
    expect(markerAvatarSignature({ ...base, logoUrl: 'https://cdn.example.com/b.png' })).not.toBe(
      signature,
    );
    expect(markerAvatarSignature({ ...base, category: 'Environment' })).not.toBe(signature);
    expect(markerAvatarSignature({ ...base, name: 'Other Org' })).not.toBe(signature);
    // The back face flips between logo and medallion on this input.
    expect(markerAvatarSignature({ ...base, hasUploadedLogo: false })).not.toBe(signature);
  });
});

describe('mountMarkerAvatar coin', () => {
  const mount = (options: { logoUrl: string | null; hasUploadedLogo: boolean; name: string }) => {
    const host = document.createElement('button');
    mountMarkerAvatar({
      host,
      logoUrl: options.logoUrl,
      name: options.name,
      categoryColor: '#7eb5a6',
      categoryIconNode: getCategoryIconNode('Education'),
      hasUploadedLogo: options.hasUploadedLogo,
      styles: COIN_CSS,
    });
    return host;
  };

  it('renders the org logo on BOTH faces when a usable logo exists', () => {
    const host = mount({
      logoUrl: 'https://cdn.example.com/acme.png',
      hasUploadedLogo: true,
      name: 'Acme Foundation',
    });
    // Two logo-styled faces, no medallion back: the coin reads as the org from both sides.
    expect(host.querySelectorAll('.face.front')).toHaveLength(2);
    expect(host.querySelectorAll('.face img')).toHaveLength(2);
    expect(host.querySelector('.face.back')).toBeNull();
  });

  it('keeps the gold medallion back for orgs without a logo', () => {
    const host = mount({ logoUrl: null, hasUploadedLogo: false, name: 'Solo Org' });
    const back = host.querySelector('.face.back');
    expect(back).not.toBeNull();
    expect(back?.querySelector('svg')).not.toBeNull();
    expect(host.querySelectorAll('.face img')).toHaveLength(0);
  });

  it('mints a slim coin: edge discs span 4px and faces sit at half thickness', () => {
    const host = mount({ logoUrl: null, hasUploadedLogo: false, name: 'Solo Org' });
    const zs = [...host.querySelectorAll<HTMLElement>('.edge')].map((edge) =>
      Number(/translateZ\((-?[\d.]+)px\)/.exec(edge.style.transform)?.[1]),
    );
    expect(zs).toHaveLength(5);
    expect(Math.min(...zs)).toBe(-2);
    expect(Math.max(...zs)).toBe(2);
    const faces = [...host.querySelectorAll<HTMLElement>('.face')];
    faces.forEach((face) => {
      expect(face.style.transform).toContain('translateZ(2.00px)');
    });
  });

  it('adds a glint to both faces so the settle sweep works on either side', () => {
    const host = mount({
      logoUrl: 'https://cdn.example.com/acme.png',
      hasUploadedLogo: true,
      name: 'Acme Foundation',
    });
    expect(host.querySelectorAll('.face .glint')).toHaveLength(2);
  });
});

describe('mountClusterFaceAvatar', () => {
  it('keeps a representative coin face and adds a +N badge', () => {
    const host = document.createElement('button');
    mountClusterFaceAvatar({
      host,
      logoUrl: null,
      name: 'River Cleanup Coalition',
      faceColor: '#7eb5a6',
      categoryIconNode: getCategoryIconNode('Environment'),
      hasUploadedLogo: false,
      extraCount: 4,
      styles: COIN_CSS,
    });

    expect(host.classList.contains('cluster')).toBe(true);
    const badge = host.querySelector('.badge');
    expect(badge?.textContent).toBe('+4');
    expect(badge?.getAttribute('aria-hidden')).toBe('true');
    // No-logo cluster -> category icon face (an inline svg), never initials or text.
    expect(host.querySelector('svg')).not.toBeNull();
  });

  it('omits the badge for a singleton (extraCount 0)', () => {
    const host = document.createElement('button');
    mountClusterFaceAvatar({
      host,
      logoUrl: null,
      name: 'Solo Org',
      faceColor: '#7eb5a6',
      categoryIconNode: getCategoryIconNode('Education'),
      hasUploadedLogo: false,
      extraCount: 0,
      styles: COIN_CSS,
    });

    expect(host.querySelector('.badge')).toBeNull();
  });
});
