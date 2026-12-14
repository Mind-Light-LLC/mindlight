import { describe, it, expect } from 'vitest';
import { derivePhilLastTurnArtifactSummary } from './philCanvasDerived';
import type { PhilMessage } from '../types';

describe('derivePhilLastTurnArtifactSummary', () => {
  it('returns null when there is no assistant row', () => {
    expect(derivePhilLastTurnArtifactSummary([])).toBeNull();
    expect(
      derivePhilLastTurnArtifactSummary([{ role: 'user', content: 'hi' } as PhilMessage]),
    ).toBeNull();
  });

  it('summarizes the latest assistant message including zeros', () => {
    const messages = [
      { role: 'user', content: 'x' } as PhilMessage,
      {
        role: 'assistant',
        content: 'reply',
        taskActions: [],
        campaignDraft: { name: 'Spring' },
        activeEntities: [{ kind: 'program', id: 'p1', title: 'P', source: 'workspace' }],
      } as PhilMessage,
    ];
    const s = derivePhilLastTurnArtifactSummary(messages);
    expect(s).not.toBeNull();
    expect(s!.hasCampaignDraft).toBe(true);
    expect(s!.hasActiveEntities).toBe(true);
    expect(s!.taskActionCount).toBe(0);
    expect(s!.hasTaskActions).toBe(false);
  });

  it('skips non-chat assistant rows and uses latest substantive assistant', () => {
    const messages = [
      {
        role: 'assistant',
        content: 'with plan',
        taskActions: [{ stepIndex: 0 }],
      } as PhilMessage,
      {
        role: 'assistant',
        type: 'audit-log',
        content: '',
      } as PhilMessage,
    ];
    const s = derivePhilLastTurnArtifactSummary(messages);
    expect(s!.taskActionCount).toBe(1);
    expect(s!.hasTaskActions).toBe(true);
  });
});
