import { describe, expect, it } from 'vitest';
import { peopleCard } from './peopleCard';

describe('peopleCard', () => {
  it('declares stencil + expanded without Popup or Face', () => {
    expect(peopleCard.stencil?.kind).toBe('figure');
    expect(peopleCard.expanded?.kind).toBe('graph-explorer');
    expect(peopleCard.expanded?.shape).toBe('wide');
    expect('Popup' in peopleCard).toBe(false);
    expect('Face' in peopleCard).toBe(false);
  });
});
