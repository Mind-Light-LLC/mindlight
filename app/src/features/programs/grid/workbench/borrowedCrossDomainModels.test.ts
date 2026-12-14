import { describe, expect, it } from 'vitest';
import {
  useDeadlinesExpanded,
  useDonorsTodayExpanded,
  useRunwayExpanded,
} from './borrowedCrossDomainModels';

describe('borrowedCrossDomainModels', () => {
  it('exports expanded model hooks for runway, deadlines, and donors today', () => {
    expect(typeof useRunwayExpanded).toBe('function');
    expect(typeof useDeadlinesExpanded).toBe('function');
    expect(typeof useDonorsTodayExpanded).toBe('function');
  });
});
