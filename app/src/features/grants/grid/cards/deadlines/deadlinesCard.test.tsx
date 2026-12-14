import { describe, expect, it } from 'vitest';
import { deadlinesCard } from './deadlinesCard';

describe('deadlinesCard', () => {
  it('declares calendar closed stencil and calendar-matrix expanded stencil without Popup', () => {
    expect(deadlinesCard.card.key).toBe('deadlines');
    expect('stencil' in deadlinesCard && deadlinesCard.stencil?.kind).toBe('calendar');
    expect(deadlinesCard.expanded?.kind).toBe('calendar-matrix');
    expect(deadlinesCard.expanded?.shape).toBe('wide');
    expect(deadlinesCard.Popup).toBeUndefined();
  });
});
