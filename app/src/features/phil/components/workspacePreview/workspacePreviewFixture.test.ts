import { describe, expect, it } from 'vitest';
import { PANTRY_ACTION, PENDING_ROW, pantryCard } from './workspacePreviewFixture';

describe('workspace preview fixture', () => {
  it('matches the projected card shape: the preview rides in data, the action in actions', () => {
    const card = pantryCard();
    expect(card.kind).toBe('workspace_preview');
    expect(card.actions).toEqual([PANTRY_ACTION]);
    expect(card.data?.approveAction).toBe('workspace-agency-approve');
    expect(Array.isArray(card.data?.cards)).toBe(true);
  });

  it('applies overrides and bridges the same action into its approval row', () => {
    expect(pantryCard({ title: 'Pantry' }).title).toBe('Pantry');
    expect(PENDING_ROW.draft_action.taskAction).toBe(PANTRY_ACTION);
  });
});
