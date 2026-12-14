import { describe, expect, it } from 'vitest';

import type { PhilTurnAuditRow } from '@api';
import { aggregatePhilUsage, parsePhilTurnRow, UNROUTED_SKILL_LABEL } from './philUsageDetail';

function row(over: Partial<PhilTurnAuditRow> = {}): PhilTurnAuditRow {
  return {
    id: 'row-1',
    createdAt: '2026-07-07T10:00:00.000Z',
    status: 'CLEARED',
    metadata: null,
    ...over,
  };
}

describe('parsePhilTurnRow', () => {
  it('extracts skill, tokens, tools, and model from a fully recorded row', () => {
    const turn = parsePhilTurnRow(
      row({
        metadata: {
          skill: 'assist',
          tokens: { prompt: 250, completion: 50, total: 300 },
          tools: ['list_active_programs', 'search_sector_knowledge'],
          model: 'claude-test-1',
        },
      }),
    );

    expect(turn.skill).toBe('assist');
    expect(turn.tokens).toEqual({ prompt: 250, completion: 50, total: 300 });
    expect(turn.tools).toEqual(['list_active_programs', 'search_sector_knowledge']);
    expect(turn.model).toBe('claude-test-1');
  });

  it('tolerates a pre-slice row with no token/tool metadata', () => {
    const turn = parsePhilTurnRow(row({ metadata: { skill: 'grant_search' } }));

    expect(turn.skill).toBe('grant_search');
    expect(turn.tokens).toBeNull();
    expect(turn.tools).toEqual([]);
    expect(turn.model).toBeNull();
  });

  it('tolerates entirely missing metadata and malformed shapes', () => {
    const missing = parsePhilTurnRow(row({ metadata: null }));
    expect(missing.skill).toBeNull();
    expect(missing.tokens).toBeNull();
    expect(missing.tools).toEqual([]);

    const malformed = parsePhilTurnRow(
      row({
        metadata: {
          skill: 42,
          tokens: 'lots',
          tools: [1, null, 'real_tool'],
          model: '',
        },
      }),
    );
    expect(malformed.skill).toBeNull();
    expect(malformed.tokens).toBeNull();
    expect(malformed.tools).toEqual(['real_tool']);
    expect(malformed.model).toBeNull();
  });

  it('derives a missing total from prompt + completion and rejects zero usage', () => {
    const derived = parsePhilTurnRow(row({ metadata: { tokens: { prompt: 10, completion: 4 } } }));
    expect(derived.tokens).toEqual({ prompt: 10, completion: 4, total: 14 });

    const zero = parsePhilTurnRow(
      row({ metadata: { tokens: { prompt: 0, completion: 0, total: 0 } } }),
    );
    expect(zero.tokens).toBeNull();
  });
});

describe('aggregatePhilUsage', () => {
  it('rolls turns up by skill and tool, tolerating unrecorded rows', () => {
    const breakdown = aggregatePhilUsage([
      row({
        id: 'a',
        metadata: {
          skill: 'assist',
          tokens: { prompt: 200, completion: 40, total: 240 },
          tools: ['list_active_programs', 'get_finance_snapshot'],
        },
      }),
      row({
        id: 'b',
        metadata: {
          skill: 'assist',
          tokens: { prompt: 50, completion: 10, total: 60 },
          tools: ['list_active_programs'],
        },
      }),
      row({ id: 'c', metadata: { skill: 'grant_search' } }),
      row({ id: 'd', metadata: null }),
    ]);

    expect(breakdown.turns).toHaveLength(4);
    expect(breakdown.turnsWithTokens).toBe(2);
    expect(breakdown.tokensAcrossTurns).toBe(300);

    expect(breakdown.bySkill).toEqual([
      { skill: 'assist', turns: 2, tokens: 300 },
      { skill: 'grant_search', turns: 1, tokens: 0 },
      { skill: UNROUTED_SKILL_LABEL, turns: 1, tokens: 0 },
    ]);

    expect(breakdown.byTool).toEqual([
      { tool: 'list_active_programs', calls: 2 },
      { tool: 'get_finance_snapshot', calls: 1 },
    ]);
  });

  it('returns an empty breakdown for no rows', () => {
    const breakdown = aggregatePhilUsage([]);
    expect(breakdown.turns).toEqual([]);
    expect(breakdown.bySkill).toEqual([]);
    expect(breakdown.byTool).toEqual([]);
    expect(breakdown.turnsWithTokens).toBe(0);
    expect(breakdown.tokensAcrossTurns).toBe(0);
  });

  it('sorts skills by recorded tokens, then turn count, then name', () => {
    const breakdown = aggregatePhilUsage([
      row({ id: 'a', metadata: { skill: 'zeta' } }),
      row({ id: 'b', metadata: { skill: 'alpha' } }),
      row({ id: 'c', metadata: { skill: 'alpha' } }),
      row({
        id: 'd',
        metadata: { skill: 'beta', tokens: { prompt: 5, completion: 5, total: 10 } },
      }),
    ]);

    expect(breakdown.bySkill.map((entry) => entry.skill)).toEqual(['beta', 'alpha', 'zeta']);
  });
});
