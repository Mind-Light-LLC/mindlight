import { describe, expect, it } from 'vitest';
import { buildPhilPreviewModules, buildPhilPreviewRegistry } from './philActionCardFixtures';

describe('philActionCardFixtures', () => {
  it('builds admin and member Phil preview card registries', () => {
    expect(
      buildPhilPreviewModules('admin').find((m) => m.card.key === 'activity')?.card.title,
    ).toBe('Activity');
    const member = buildPhilPreviewRegistry('member');
    expect(member.seeds).toEqual(['connections', 'guardrails', 'activity', 'chats']);
    expect(member.registry.modules.get('activity')?.card.title).toBe('Your activity');
  });
});
