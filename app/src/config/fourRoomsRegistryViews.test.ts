import { describe, expect, it } from 'vitest';
import * as views from './fourRoomsRegistryViews';

describe('fourRoomsRegistryViews', () => {
  it('re-exports secondary views for lazy workspace loading', () => {
    expect(typeof views.EventsView).toBe('function');
  });
});
