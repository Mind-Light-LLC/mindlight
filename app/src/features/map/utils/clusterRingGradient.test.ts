import { describe, expect, it } from 'vitest';
import { clusterRingGradient } from './markerAvatar';

describe('clusterRingGradient', () => {
  it('renders proportional conic stops in order', () => {
    const css = clusterRingGradient([
      { color: '#aaa', share: 0.75 },
      { color: '#bbb', share: 0.25 },
    ]);
    expect(css).toBe('conic-gradient(#aaa 0.0deg 270.0deg, #bbb 270.0deg 360.0deg)');
  });

  it('normalizes shares that do not sum to one (capped segments)', () => {
    const css = clusterRingGradient([
      { color: '#aaa', share: 0.5 },
      { color: '#bbb', share: 0.5 },
      { color: '#ccc', share: 0.5 },
    ]);
    expect(css).toContain('#aaa 0.0deg 120.0deg');
    expect(css).toContain('#ccc 240.0deg 360.0deg');
  });

  it('returns null for empty, single-segment, or zero-share input (plain coin)', () => {
    expect(clusterRingGradient(undefined)).toBeNull();
    expect(clusterRingGradient([])).toBeNull();
    expect(clusterRingGradient([{ color: '#aaa', share: 1 }])).toBeNull();
    expect(
      clusterRingGradient([
        { color: '#aaa', share: 0 },
        { color: '#bbb', share: 0 },
      ]),
    ).toBeNull();
  });
});
