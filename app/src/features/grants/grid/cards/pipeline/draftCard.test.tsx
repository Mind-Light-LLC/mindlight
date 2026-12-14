import { describe, expect, it } from 'vitest';
import { draftCard } from './draftCard';

describe('draftCard', () => {
  it('declares checklist closed stencil and creator-studio expanded stencil without Popup', () => {
    expect(draftCard.card.key).toBe('draft');
    expect('stencil' in draftCard && draftCard.stencil?.kind).toBe('checklist');
    expect(draftCard.expanded?.kind).toBe('creator-studio');
    expect(draftCard.expanded?.shape).toBe('wide');
    expect(draftCard.Popup).toBeUndefined();
  });
});
