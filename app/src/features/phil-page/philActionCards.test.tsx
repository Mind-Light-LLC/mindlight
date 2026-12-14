import { describe, expect, it } from 'vitest';
import { buildPhilCardModules, buildPhilCardRegistry } from './philActionCards';

describe('philActionCards', () => {
  it('builds the four Phil action cards for admins and scopes title to Your activity for members', () => {
    const adminModules = buildPhilCardModules(true);
    expect(adminModules.map((m) => m.card.key)).toEqual([
      'connections',
      'guardrails',
      'activity',
      'chats',
    ]);
    expect(adminModules.find((m) => m.card.key === 'activity')?.card.title).toBe('Activity');

    const memberReg = buildPhilCardRegistry(false);
    expect(memberReg.seeds).toEqual(['connections', 'guardrails', 'activity', 'chats']);
    expect(memberReg.registry.modules.get('activity')?.card.title).toBe('Your activity');
  });
});
