import { describe, expect, it } from 'vitest';
import { resolveRoomAgentWorker } from './stakeholderAgentActivity';

describe('stakeholderAgentActivity', () => {
  it('returns distinct active and sibling room agents for every stakeholder role', () => {
    const committees = resolveRoomAgentWorker('board', 'committees');
    expect(committees.agentName).toBe('Phil Committee Packet Agent');
    expect(committees.steps.length).toBeGreaterThanOrEqual(2);
    expect(committees.siblingRoomLabel).toBe('990 & Audit');

    const matching = resolveRoomAgentWorker('corporate', 'matching');
    expect(matching.agentName).toBe('Phil Match Verification Agent');
    expect(matching.siblingRoomLabel).toBe('Team Shifts');

    const pantry = resolveRoomAgentWorker('beneficiaries', 'pantry');
    expect(pantry.agentName).toBe('Phil Pantry Logistics Agent');
  });
});
