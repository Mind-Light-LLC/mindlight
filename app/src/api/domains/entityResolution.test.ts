import { describe, it, expect } from 'vitest';
import {
  generateCandidatePairs,
  scoreEntityPair,
  mergeWithSurvivorship,
  classifyByThreshold,
  reconcileEntities,
  DEFAULT_THRESHOLDS,
} from './entityResolution';
import type {
  AdjudicationResult,
  EntityAdjudicator,
  GovernanceGateway,
  GovernanceOutcome,
  MergeDecision,
  ReconcileContext,
  ResolvableEntity,
} from './entityResolution';
import { buildAttribution } from '@/types/provenance';

function program(
  id: string,
  name: string,
  extra: Partial<ResolvableEntity> = {},
): ResolvableEntity {
  return { id, kind: 'program', nonprofitId: 'np-1', name, ...extra };
}

/** A gateway that records calls instead of writing, for assertions. */
function fakeGateway(): GovernanceGateway & {
  auto: MergeDecision[];
  human: MergeDecision[];
} {
  const auto: MergeDecision[] = [];
  const human: MergeDecision[] = [];
  return {
    auto,
    human,
    async recordAutoMerge(decision): Promise<GovernanceOutcome> {
      auto.push(decision);
      return { applied: true, workItemId: 'wi-auto', message: 'queued auto' };
    },
    async enqueueHumanMerge(decision): Promise<GovernanceOutcome> {
      human.push(decision);
      return { applied: true, workItemId: 'wi-human', message: 'queued human' };
    },
  };
}

const CTX: ReconcileContext = { nonprofitId: 'np-1', userId: 'user-1' };

describe('entityResolution - matching: candidate generation (blocking)', () => {
  it('blocks records by leading name token and skips cross-block pairs', () => {
    const records = [
      program('a', 'Clean Water Initiative'),
      program('b', 'Clean Water Project'),
      program('c', 'Forest Restoration'),
    ];
    const pairs = generateCandidatePairs(records);
    // a and b share the "clean" block; c is alone.
    expect(pairs).toHaveLength(1);
    expect([pairs[0].left.id, pairs[0].right.id].sort()).toEqual(['a', 'b']);
  });

  it('never pairs a record with itself and dedups by block', () => {
    const records = [program('a', 'Youth Mentoring'), program('a', 'Youth Mentoring')];
    const pairs = generateCandidatePairs(records);
    expect(pairs.every((p) => p.left.id !== p.right.id)).toBe(true);
  });
});

describe('entityResolution - matching: deterministic exact-key', () => {
  it('matches on shared EIN and scores combined 1 even with different names', () => {
    const a = program('a', 'Helping Hands', { exactKeys: { ein: '12-3456789' } });
    const b = program('b', 'Helping Hands Foundation Inc', { exactKeys: { ein: '12-3456789' } });
    const score = scoreEntityPair(a, b);
    expect(score.signals.exactKeyMatch).toBe(true);
    expect(score.signals.matchedKey).toBe('ein');
    expect(score.deterministic).toBe(1);
    expect(score.combined).toBe(1);
  });

  it('does not match when exact keys differ or are empty', () => {
    const a = program('a', 'Alpha', { exactKeys: { ein: '11-1111111' } });
    const b = program('b', 'Beta', { exactKeys: { ein: '' } });
    const score = scoreEntityPair(a, b);
    expect(score.signals.exactKeyMatch).toBe(false);
    expect(score.deterministic).toBe(0);
  });
});

describe('entityResolution - matching: probabilistic fuzzy name-key', () => {
  it('scores legal-form noise away so near-identical names rank high', () => {
    const a = program('a', 'The Clean Water Initiative, Inc.');
    const b = program('b', 'Clean Water Initiative');
    const score = scoreEntityPair(a, b);
    expect(score.signals.nameKeyMatch).toBe(true);
    expect(score.fuzzy).toBeGreaterThan(0.95);
  });

  it('scores unrelated names low', () => {
    const score = scoreEntityPair(program('a', 'Clean Water'), program('b', 'Mountain Trails'));
    expect(score.fuzzy).toBeLessThan(0.4);
    expect(score.combined).toBeLessThan(0.4);
  });

  it('handles empty names without throwing and yields zero fuzzy', () => {
    const score = scoreEntityPair(program('a', ''), program('b', ''));
    expect(score.fuzzy).toBe(0);
    expect(score.signals.nameKeyMatch).toBe(false);
  });
});

describe('entityResolution - threshold routing', () => {
  it('routes strictly above autoMergeAt to auto_merge', () => {
    expect(classifyByThreshold(0.93)).toBe('auto_merge');
    expect(classifyByThreshold(DEFAULT_THRESHOLDS.autoMergeAt)).toBe('human_merge');
  });

  it('routes the ambiguous band to human_merge inclusive of the lower bound', () => {
    expect(classifyByThreshold(DEFAULT_THRESHOLDS.humanMergeAt)).toBe('human_merge');
    expect(classifyByThreshold(0.8)).toBe('human_merge');
  });

  it('routes below humanMergeAt to distinct', () => {
    expect(classifyByThreshold(0.5)).toBe('distinct');
  });

  it('falls back to safe defaults when thresholds are incoherent', () => {
    // autoMergeAt below humanMergeAt is rejected; defaults apply.
    expect(classifyByThreshold(0.6, { autoMergeAt: 0.2, humanMergeAt: 0.9 })).toBe('distinct');
  });
});

describe('entityResolution - survivorship', () => {
  it('lets the higher ladder level win each field and records the reason', () => {
    const left = program('a', 'Old Name', {
      attributes: { region: 'east' },
      attributions: {
        region: buildAttribution({ source: 'self_attested', source_ref: 'admin' }),
      },
    });
    const right = program('b', 'Old Name', {
      attributes: { region: 'west' },
      attributions: {
        region: buildAttribution({ source: 'irs_990', source_ref: 'filing-2024' }),
      },
    });
    const result = mergeWithSurvivorship(left, right);
    expect(result.merged.region).toBe('west');
    const regionResolution = result.resolutions.find((r) => r.field === 'region');
    expect(regionResolution?.winner).toBe('right');
    expect(result.attributions.region?.source).toBe('irs_990');
  });

  it('keeps the incumbent (left) on a full tie', () => {
    const attribution = buildAttribution({ source: 'candid', source_ref: 'rec-1' });
    const left = program('a', 'Same', { attributes: { x: 'L' }, attributions: { x: attribution } });
    const right = program('b', 'Same', {
      attributes: { x: 'R' },
      attributions: { x: attribution },
    });
    const result = mergeWithSurvivorship(left, right);
    expect(result.merged.x).toBe('L');
    expect(result.resolutions.find((r) => r.field === 'x')?.winner).toBe('left');
  });

  it('takes the only side that has a field', () => {
    const left = program('a', 'Same', { attributes: { onlyLeft: 'yes' } });
    const right = program('b', 'Same');
    const result = mergeWithSurvivorship(left, right);
    expect(result.merged.onlyLeft).toBe('yes');
  });
});

describe('entityResolution - cascade routing through governance', () => {
  it('refuses donor dedup with a clear held-PII result', async () => {
    const result = await reconcileEntities({
      kind: 'donor',
      records: [],
      context: CTX,
    });
    expect(result.supported).toBe(false);
    if (!result.supported) {
      expect(result.heldWave).toBe('pprl-bloom-filters');
      expect(result.reason.toLowerCase()).toContain('pii');
    }
  });

  it('refuses beneficiary dedup', async () => {
    const result = await reconcileEntities({ kind: 'beneficiary', records: [], context: CTX });
    expect(result.supported).toBe(false);
  });

  it('auto-merges a deterministic EIN match through recordAutoMerge', async () => {
    const gateway = fakeGateway();
    const records = [
      program('a', 'Helping Hands', { exactKeys: { ein: '12-3456789' } }),
      program('b', 'Helping Hands Foundation', { exactKeys: { ein: '12-3456789' } }),
    ];
    const result = await reconcileEntities({ kind: 'program', records, context: CTX }, { gateway });
    expect(result.supported).toBe(true);
    if (result.supported) {
      expect(result.autoMerged).toHaveLength(1);
      expect(result.queuedForHuman).toHaveLength(0);
    }
    expect(gateway.auto).toHaveLength(1);
    // Auto-merge carries a survivorship plan; nothing is silently merged.
    expect(gateway.auto[0].survivorship).toBeDefined();
    expect(gateway.auto[0].band).toBe('auto_merge');
  });

  it('queues an ambiguous pair for human merge and never silently merges it', async () => {
    const gateway = fakeGateway();
    // Partial overlap lands in the ambiguous band without an exact key.
    const records = [
      program('a', 'Riverside Food Bank'),
      program('b', 'Riverside Community Food Bank'),
    ];
    const result = await reconcileEntities({ kind: 'program', records, context: CTX }, { gateway });
    expect(result.supported).toBe(true);
    if (result.supported) {
      expect(result.queuedForHuman.length).toBeGreaterThanOrEqual(1);
      expect(result.autoMerged).toHaveLength(0);
    }
    expect(gateway.human.length).toBeGreaterThanOrEqual(1);
    expect(gateway.human[0].band).toBe('human_merge');
  });

  it('runs the adjudicator only on the ambiguous band and can lift to auto_merge', async () => {
    const gateway = fakeGateway();
    const seen: string[] = [];
    const adjudicator: EntityAdjudicator = async (pair): Promise<AdjudicationResult> => {
      seen.push(`${pair.left.id}-${pair.right.id}`);
      return { verdict: 'same', confidence: 0.95, rationale: 'same org, different suffix' };
    };
    const records = [
      program('a', 'Riverside Food Bank'),
      program('b', 'Riverside Community Food Bank'),
    ];
    const result = await reconcileEntities(
      { kind: 'program', records, context: CTX },
      { gateway, adjudicator },
    );
    expect(seen).toHaveLength(1); // only the ambiguous pair was adjudicated
    expect(result.supported).toBe(true);
    if (result.supported) {
      expect(result.autoMerged).toHaveLength(1);
      expect(result.decisions[0].adjudication?.verdict).toBe('same');
    }
  });

  it('fails safe to human_merge when the adjudicator throws', async () => {
    const gateway = fakeGateway();
    const adjudicator: EntityAdjudicator = async () => {
      throw new Error('llm down');
    };
    const records = [
      program('a', 'Riverside Food Bank'),
      program('b', 'Riverside Community Food Bank'),
    ];
    const result = await reconcileEntities(
      { kind: 'program', records, context: CTX },
      { gateway, adjudicator },
    );
    if (result.supported) {
      expect(result.autoMerged).toHaveLength(0);
      expect(result.queuedForHuman).toHaveLength(1);
    }
  });

  it('drops a pair to distinct when the adjudicator says different', async () => {
    const gateway = fakeGateway();
    const adjudicator: EntityAdjudicator = async () => ({
      verdict: 'different',
      confidence: 0.9,
      rationale: 'unrelated programs',
    });
    const records = [
      program('a', 'Riverside Food Bank'),
      program('b', 'Riverside Community Food Bank'),
    ];
    const result = await reconcileEntities(
      { kind: 'program', records, context: CTX },
      { gateway, adjudicator },
    );
    if (result.supported) {
      expect(result.distinctCount).toBe(1);
      expect(result.queuedForHuman).toHaveLength(0);
      expect(result.autoMerged).toHaveLength(0);
    }
  });

  it('returns an empty decision set for a single record', async () => {
    const gateway = fakeGateway();
    const result = await reconcileEntities(
      { kind: 'funder', records: [program('a', 'Solo')], context: CTX },
      { gateway },
    );
    if (result.supported) {
      expect(result.decisions).toHaveLength(0);
      expect(result.distinctCount).toBe(0);
    }
  });
});
