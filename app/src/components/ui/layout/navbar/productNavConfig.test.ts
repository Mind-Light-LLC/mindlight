import { describe, expect, it } from 'vitest';
import { NAV_TOP_DROPDOWN_CHILDREN, NAV_TOP_PRODUCT_CHILDREN } from '@/config/navigation';
import { groupNavChildren } from './groupNavChildren';

// Routes the Product dropdown may point at, each checked to exist in
// src/app/routes (pricingAndSolutionsRoutes.tsx for /meet-phil and the four
// /product/<area> pages, which pricingAndSolutionsRoutes.test.tsx renders
// through that table; homeMapWorkRoutes.tsx for /map). Adding a destination
// means adding it here after confirming the route, never linking to one that
// is not there.
const KNOWN_ROUTES = new Set([
  '/meet-phil',
  '/product/grants',
  '/product/donors',
  '/product/programs',
  '/product/finances',
  '/map',
]);

describe('NAV_TOP_PRODUCT_CHILDREN shape', () => {
  it('leads with Meet Phil, then the four workspace areas, then the Giving Map', () => {
    expect(NAV_TOP_PRODUCT_CHILDREN.map((c) => c.id)).toEqual([
      'meet-phil',
      'grants',
      'donors',
      'programs',
      'finances',
      'giving-map',
    ]);
  });

  it('groups exactly the four areas under Workspace', () => {
    const sections = groupNavChildren(NAV_TOP_PRODUCT_CHILDREN);
    expect(sections.map((s) => s.group)).toEqual([undefined, 'Workspace', undefined]);
    expect(sections[1].items.map((c) => c.label)).toEqual([
      'Grants',
      'Donors',
      'Programs',
      'Finances',
    ]);
  });

  it('gives every item a one-line description with no em dash', () => {
    for (const child of NAV_TOP_PRODUCT_CHILDREN) {
      expect(child.description, child.id).toBeTruthy();
      expect(child.description).not.toMatch(/—/);
      expect(child.description?.length ?? 0).toBeLessThanOrEqual(100);
    }
  });

  it('links only to routes that exist', () => {
    for (const child of NAV_TOP_PRODUCT_CHILDREN) {
      expect(KNOWN_ROUTES.has(child.to), `${child.id} -> ${child.to}`).toBe(true);
    }
  });

  it('features Meet Phil, and only Meet Phil, pointing at /meet-phil', () => {
    const phil = NAV_TOP_PRODUCT_CHILDREN[0];
    expect(phil).toMatchObject({ id: 'meet-phil', label: 'Meet Phil', to: '/meet-phil' });
    expect(phil.description).toBe(
      'Your colleague inside the workspace. He reads, drafts, and waits for your yes.',
    );
    expect(NAV_TOP_PRODUCT_CHILDREN.filter((c) => c.featured).map((c) => c.id)).toEqual([
      'meet-phil',
    ]);
  });

  it('is what the Product dropdown renders', () => {
    expect(NAV_TOP_DROPDOWN_CHILDREN.product).toBe(NAV_TOP_PRODUCT_CHILDREN);
  });
});

describe('groupNavChildren', () => {
  it('keeps config order and starts a new section when the group changes', () => {
    const sections = groupNavChildren([
      { id: 'a', label: 'A', to: '/a', group: 'X' },
      { id: 'b', label: 'B', to: '/b' },
      { id: 'c', label: 'C', to: '/c', group: 'X' },
    ]);
    expect(sections.map((s) => [s.group, s.items.map((i) => i.id)])).toEqual([
      ['X', ['a']],
      [undefined, ['b']],
      ['X', ['c']],
    ]);
  });
});
