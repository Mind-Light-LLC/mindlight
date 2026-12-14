import { describe, it, expect } from 'vitest';
import { toggleReactionInMeta, userHasReacted } from './teamMessageMeta';

describe('teamMessageMeta', () => {
  it('toggles reactions for a user', () => {
    let meta = toggleReactionInMeta({}, '👍', 'user-1');
    expect(meta.reactions?.['👍']).toEqual(['user-1']);
    expect(userHasReacted(meta, '👍', 'user-1')).toBe(true);

    meta = toggleReactionInMeta(meta, '👍', 'user-1');
    expect(meta.reactions?.['👍']).toBeUndefined();
  });

  it('supports agent reactor ids', () => {
    const meta = toggleReactionInMeta({}, '👀', 'agent:phil');
    expect(meta.reactions?.['👀']).toEqual(['agent:phil']);
  });
});
