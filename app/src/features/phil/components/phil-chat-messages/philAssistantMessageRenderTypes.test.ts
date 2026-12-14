import { describe, expect, it } from 'vitest';
import { philBlockCitations, philBlockKind } from './philAssistantMessageRenderTypes';
import type { PhilBlock } from '@/types/philEnvelope';

describe('philBlockKind', () => {
  it('reads the declared kind', () => {
    const block: PhilBlock = { kind: 'prose', markdown: 'hello' };
    expect(philBlockKind(block)).toBe('prose');
  });

  it('reads a kind the union has no member for, which is why the widening exists', () => {
    // `entity_chip` is announced over `block_start` but has no member interface
    // in `PhilBlock` yet, so it reaches the render path at runtime and the
    // message body filters it out. If this returned anything else, the chip
    // would render through the unknown-kind fallback in the middle of the prose.
    const chip = { kind: 'entity_chip', entityId: 'e1' } as unknown as PhilBlock;
    expect(philBlockKind(chip)).toBe('entity_chip');
  });
});

describe('philBlockCitations', () => {
  it('returns the citations a block declares', () => {
    const block: PhilBlock = {
      kind: 'prose',
      markdown: 'hello',
      citations: [{ kind: 'program', programId: 'p1' }],
    };
    expect(philBlockCitations(block)).toHaveLength(1);
  });

  it('returns an empty list for a block kind that declares none', () => {
    const block: PhilBlock = {
      kind: 'card',
      card: { id: 'c1', kind: 'summary', title: 'Card' },
    };
    expect(philBlockCitations(block)).toEqual([]);
  });

  it('returns an empty list when the field is absent or not an array', () => {
    const bare: PhilBlock = { kind: 'prose', markdown: 'hello' };
    expect(philBlockCitations(bare)).toEqual([]);
    const malformed = {
      kind: 'prose',
      markdown: 'hello',
      citations: 'nope',
    } as unknown as PhilBlock;
    expect(philBlockCitations(malformed)).toEqual([]);
  });
});
