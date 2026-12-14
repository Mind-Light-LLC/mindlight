import { describe, expect, it } from 'vitest';
import * as routes from './marketingSolutionsLazyRoutes';

describe('marketingSolutionsLazyRoutes', () => {
  it('re-exports deferred marketing and product-overview route components', () => {
    expect(typeof routes.PricingPage).toBe('function');
    expect(typeof routes.MeetPhilPage).toBe('function');
    expect(typeof routes.GrantsProductPage).toBe('function');
  });
});
