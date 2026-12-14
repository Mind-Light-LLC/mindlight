import { describe, expect, it } from 'vitest';
import type { PhilMessage } from '../../types';
import {
  applyQuietChrome,
  isInternalPlanCard,
  shouldShowUiActionPills,
  userRequestedSources,
} from './philQuietChrome';

const planCard = { id: 't-plan', kind: 'plan', title: 'This turn', data: { kind: 'turn_plan' } };
const pills = [{ id: 'a', label: 'Review the staged draft details before approving' }];
const base = (extra: Record<string, unknown> = {}): PhilMessage =>
  ({ role: 'assistant', content: 'Hi', uiActions: pills, ...extra }) as unknown as PhilMessage;

describe('philQuietChrome', () => {
  it('detects the internal plan card', () => {
    expect(isInternalPlanCard(planCard)).toBe(true);
    expect(isInternalPlanCard({ kind: 'plan', title: 'This turn' })).toBe(true);
    expect(isInternalPlanCard({ kind: 'summary', title: 'Grants' })).toBe(false);
    expect(isInternalPlanCard(null)).toBe(false);
  });

  it('strips plan cards and card blocks by default', () => {
    const real = { id: 'g', kind: 'summary', title: 'Grants' };
    const out = applyQuietChrome(
      base({
        cards: [planCard, real],
        blocks: [
          { kind: 'card', card: planCard },
          { kind: 'card', card: real },
        ],
      }),
      { operatorChrome: false },
    ) as unknown as { cards: unknown[]; blocks: unknown[] };
    expect(out.cards).toEqual([real]);
    expect(out.blocks).toHaveLength(1);
  });

  it('keeps plan cards when the operator flag is on', () => {
    const msg = base({ cards: [planCard] });
    expect(applyQuietChrome(msg, { operatorChrome: true })).toBe(msg);
  });

  it('drops pill walls on greetings and plain Q&A', () => {
    const out = applyQuietChrome(base({ cards: [planCard] }), { operatorChrome: false });
    expect(out.uiActions).toEqual([]);
    expect(shouldShowUiActionPills(base(), { operatorChrome: false })).toBe(false);
  });

  it('suppresses generic uiActions pill walls on normal turns even with drafts, tasks, clarify, or cards', () => {
    for (const extra of [
      { draftAction: { kind: 'x' } },
      { taskActions: [{ id: 't' }] },
      { clarifyQuestions: [{ id: 'q' }] },
      { cards: [{ id: 'g', kind: 'summary', title: 'Grants' }] },
    ]) {
      expect(applyQuietChrome(base(extra), { operatorChrome: false }).uiActions).toEqual([]);
      expect(shouldShowUiActionPills(base(extra), { operatorChrome: false })).toBe(false);
    }
    expect(shouldShowUiActionPills(base(), { operatorChrome: true })).toBe(true);
  });

  it('detects explicit source requests and stays false on normal prompts', () => {
    expect(userRequestedSources('where did that come from?')).toBe(true);
    expect(userRequestedSources('Where is that from')).toBe(true);
    expect(userRequestedSources('Can you cite that figure?')).toBe(true);
    expect(userRequestedSources('Show me the sources')).toBe(true);
    expect(userRequestedSources('Which record has that number?')).toBe(true);
    expect(userRequestedSources('Show proof please')).toBe(true);
    expect(userRequestedSources('Include citations')).toBe(true);

    expect(userRequestedSources(null)).toBe(false);
    expect(userRequestedSources(undefined)).toBe(false);
    expect(userRequestedSources('')).toBe(false);
    expect(userRequestedSources('What are our active grants?')).toBe(false);
    expect(userRequestedSources('Show me our Q3 budget summary')).toBe(false);
  });

  it('leaves user rows untouched', () => {
    const user = { role: 'user', content: 'hi', uiActions: pills } as unknown as PhilMessage;
    expect(applyQuietChrome(user, { operatorChrome: false })).toBe(user);
  });
});
