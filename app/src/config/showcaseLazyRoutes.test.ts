import { describe, expect, it } from 'vitest';
import * as routes from './showcaseLazyRoutes';

describe('showcaseLazyRoutes', () => {
  it('re-exports utility and showcase route components', () => {
    expect(typeof routes.NotFound).toBe('function');
    expect(typeof routes.DoorCheckInPage).toBe('function');
  });
});
