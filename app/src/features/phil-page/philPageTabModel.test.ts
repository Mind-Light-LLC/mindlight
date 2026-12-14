import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PHIL_PAGE_TAB,
  nextPhilPageTab,
  parsePhilPageTab,
  philPageTabAddress,
} from './philPageTabModel';

describe('Phil page pill addresses', () => {
  it('keeps phil:overview on Active now and adds one segment for the other pills', () => {
    expect(parsePhilPageTab('phil:overview')).toBe(DEFAULT_PHIL_PAGE_TAB);
    expect(parsePhilPageTab('phil:overview:activity')).toBe('activity');
    expect(parsePhilPageTab(' phil:overview:access:extra ')).toBe('access');
    expect(philPageTabAddress('now')).toBe('phil:overview');
    expect(philPageTabAddress('guardrails')).toBe('phil:overview:guardrails');
  });

  it('opens Active now for an unknown pill and ignores addresses that are not the page', () => {
    expect(parsePhilPageTab('phil:overview:memory')).toBe('now');
    expect(parsePhilPageTab('phil')).toBeNull();
    expect(parsePhilPageTab('donors:segments')).toBeNull();
    expect(parsePhilPageTab(null)).toBeNull();
  });

  it('moves with the arrow keys, wraps at both ends, and jumps with Home and End', () => {
    expect(nextPhilPageTab('now', 'ArrowRight')).toBe('access');
    expect(nextPhilPageTab('guardrails', 'ArrowRight')).toBe('now');
    expect(nextPhilPageTab('now', 'ArrowLeft')).toBe('guardrails');
    expect(nextPhilPageTab('activity', 'Home')).toBe('now');
    expect(nextPhilPageTab('now', 'End')).toBe('guardrails');
    expect(nextPhilPageTab('now', 'Enter')).toBeNull();
  });
});
