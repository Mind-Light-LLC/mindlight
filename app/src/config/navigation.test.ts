import { describe, it, expect } from 'vitest';
import {
  getPermittedNavigation,
  getPermittedFooter,
  getPermittedMobileNavigation,
  NAV_DROPDOWNS,
  FOOTER_COLUMNS,
  NAV_TOP_LINKS,
} from './navigation';

describe('Navigation Capability Filtering', () => {
  describe('getPermittedNavigation', () => {
    it('returns all items if no capabilities are provided', () => {
      const result = getPermittedNavigation([]);
      expect(result).toEqual(NAV_DROPDOWNS);
    });

    it('returns all items if capabilities is null', () => {
      const result = getPermittedNavigation(null);
      expect(result).toEqual(NAV_DROPDOWNS);
    });

    it('filters out items without requiredCapability', () => {
      // Mock capabilities to only include 'feature:impact_crm'
      const capabilities = ['feature:impact_crm'];
      const result = getPermittedNavigation(capabilities);

      const platformOS = result.platform.sections.find((s) => s.title === 'Operating System');
      const impactCrmItem = platformOS.items.find((i) => i.id === 'impact-crm');
      expect(impactCrmItem).toBeDefined();
      expect(platformOS.items).toHaveLength(1);

      const infrastructure = result.platform.sections.find((s) => s.title === 'Infrastructure');
      const aiGovItem = infrastructure.items.find((i) => i.id === 'ai-governance');
      expect(aiGovItem).toBeDefined();

      const paymentHandlingItem = infrastructure.items.find((i) => i.id === 'payment-handling');
      expect(paymentHandlingItem).toBeUndefined();
    });

    it('retains section structure even if some items are removed', () => {
      const result = getPermittedNavigation(['feature:financial_command_center']);

      const infrastructure = result.platform.sections.find((s) => s.title === 'Infrastructure');
      expect(infrastructure.items).toHaveLength(2); // Has payment-handling and ai-governance

      const platformOS = result.platform.sections.find((s) => s.title === 'Operating System');
      expect(platformOS).toBeUndefined(); // Entire section should be removed if empty
    });
  });

  describe('NAV_TOP_LINKS', () => {
    it('is Product, Learn more, Pricing, Resources and Trust', () => {
      expect(NAV_TOP_LINKS).toEqual([
        { id: 'product', type: 'dropdown', label: 'Product' },
        { id: 'learn-more', type: 'link', label: 'Learn more', to: '/how-we-work' },
        { id: 'pricing', type: 'link', label: 'Pricing', to: '/pricing' },
        { id: 'resources', type: 'dropdown', label: 'Resources' },
        { id: 'trust', type: 'dropdown', label: 'Trust' },
      ]);
    });
  });

  describe('getPermittedFooter', () => {
    it('returns all columns if no capabilities are provided', () => {
      const result = getPermittedFooter([]);
      expect(result).toEqual(FOOTER_COLUMNS);
    });

    it('returns the trimmed Mind Light, Explore, and Legal columns', () => {
      const result = getPermittedFooter([]);
      const titles = result.map((c) => c.title);
      expect(titles).toEqual(['Mind Light', 'Explore', 'Legal']);
    });

    it('offers Learn more and Try it, and links no parked page', () => {
      const items = getPermittedFooter([]).flatMap((c) => c.items);
      const ctas = items.find((i) => i.label === 'Learn more');
      expect(ctas?.to).toBe('/how-we-work');
      expect(items.find((i) => i.label === 'Try it')?.to).toBe('/login');
      const targets = items.map((i) => i.to).filter(Boolean);
      expect(targets).toContain('/pricing');
      for (const parked of ['/trust', '/operating-system', '/waitlist', '/faq', '/press']) {
        expect(targets).not.toContain(parked);
      }
    });
  });

  describe('getPermittedMobileNavigation', () => {
    it('removes expandable sections if all their items are restricted', () => {
      // No capabilities passed = should return full mapping initially except admin overrides
      const fullResult = getPermittedMobileNavigation([]);

      // Providing only dummy capability should wipe restricted menus
      const restrictedResult = getPermittedMobileNavigation(['dummy_capability']);

      const platformMenu = restrictedResult.find((s) => s.id === 'platform');

      // It should only retain non-restricted items. Let's check what's left.
      // ai-governance has no requirement, so platform should still exist with length 1.
      expect(platformMenu.items).toHaveLength(1);
      expect(platformMenu.items[0].id).toBe('ai-governance');
    });

    it('maintains explicit non-expandable top level items', () => {
      const result = getPermittedMobileNavigation(['dummy_capability']);

      // /security now redirects to /trust; the public trust page is the
      // explicit non-expandable top level item (see MOBILE_SECTIONS).
      const trustLink = result.find((s) => s.id === 'trust');
      const pricingLink = result.find((s) => s.id === 'pricing');

      expect(trustLink).toBeDefined();
      expect(pricingLink).toBeDefined();
    });
  });
});

describe('Footer legal column', () => {
  it('links the binding legal documents by name', () => {
    const legal = FOOTER_COLUMNS.find((column) => column.title === 'Legal');
    const links = legal?.items.map((item) => ('to' in item ? item.to : undefined));
    expect(links).toEqual(
      expect.arrayContaining(['/terms', '/privacy-policy', '/security', '/disclaimer', '/sms']),
    );
  });
});
