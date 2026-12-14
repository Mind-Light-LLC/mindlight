/**
 * Tier-limit resolution is a paywall. Every one of these assertions describes a
 * way a workspace could silently get capability it did not pay for (or lose
 * capability it did), which is exactly the class of regression an autonomous
 * agent editing this file would not notice.
 *
 * Caps themselves live in src/config/tier-limits.manifest.json and are meant to
 * change; these tests assert the RESOLUTION RULES (aliasing, fallback, ranking,
 * unlimited normalization) and pin only the handful of caps whose value is a
 * product promise. Read them against docs/product/PLAN_TIERS_AND_SERVICES.md.
 */
import { describe, expect, it } from 'vitest';
import manifest from '@config/tier-limits.manifest.json';
import {
  TIER_LIMITS,
  canCreateCustomWidget,
  canUseWidgetLevel,
  getProWorkflowLimits,
  getTierLimits,
  getWidgetTierLimits,
  meetsTierRequirement,
} from './tierLimits';

const CANONICAL = ['free', 'plus', 'pro', 'verified'] as const;

describe('getTierLimits — resolution and fallback', () => {
  it('resolves each canonical tier to its own manifest entry', () => {
    for (const tier of CANONICAL) {
      const resolved = getTierLimits(tier);
      const declared = manifest.limits[tier] as Record<string, unknown>;
      // Same shape as the manifest; values differ only where the runtime
      // normalizes the "unlimited" sentinel into Infinity (asserted below).
      expect(Object.keys(resolved).sort()).toEqual(Object.keys(declared).sort());
      for (const group of Object.keys(declared)) {
        expect(Object.keys(resolved[group]).sort()).toEqual(
          Object.keys(declared[group] as object).sort(),
        );
      }
    }
  });

  it('falls back to FREE for unknown plan strings, never to a paid tier', () => {
    for (const bogus of ['platinum', 'enterprise_plus', 'PRO ', 'nonsense', '{}']) {
      expect(getTierLimits(bogus)).toEqual(getTierLimits('free'));
    }
  });

  it('falls back to FREE for null, undefined, and empty/whitespace plan types', () => {
    for (const empty of [null, undefined, '', '   ']) {
      expect(getTierLimits(empty)).toEqual(getTierLimits('free'));
    }
  });

  it('maps every legacy alias to its target tier, so a renamed plan cannot silently downgrade', () => {
    for (const [alias, target] of Object.entries(manifest.aliases)) {
      expect(getTierLimits(alias)).toEqual(getTierLimits(target));
    }
  });

  it('treats `discovery` as free — it is a viewer tier, not a paid one', () => {
    expect(getTierLimits('discovery')).toEqual(getTierLimits('free'));
    expect(getTierLimits('discovery').financials.accessible).toBe(false);
  });

  it('is case-SENSITIVE and fails closed: "Pro" is not "pro"', () => {
    // Documents real behaviour rather than wishing it away. Callers must
    // normalize case before asking; if that ever changes, this test should be
    // updated deliberately, not silently.
    expect(getTierLimits('Pro')).toEqual(getTierLimits('free'));
  });
});

describe('getTierLimits — entitlements that are product promises', () => {
  it('free cannot use the AI grant writer and has zero AI writes', () => {
    const free = getTierLimits('free');
    expect(free.grants.canUseAIWriter).toBe(false);
    expect(free.grants.maxWrites).toBe(0);
    expect(free.grants.canApply).toBe(false);
  });

  it('free cannot reach financial intelligence', () => {
    expect(getTierLimits('free').financials.accessible).toBe(false);
  });

  it('a paid tier unlocks what free cannot reach', () => {
    const pro = getTierLimits('pro');
    expect(pro.financials.accessible).toBe(true);
    expect(pro.grants.canUseAIWriter).toBe(true);
  });

  it('plus ($50 base paid tier) opens the full workspace: financials, marketing, writer, shared kits, unlimited programs and team seats', () => {
    const plus = getTierLimits('plus');
    expect(plus.financials.accessible).toBe(true);
    expect(plus.marketing.accessible).toBe(true);
    expect(plus.grants.canApply).toBe(true);
    expect(plus.grants.canUseAIWriter).toBe(true);
    expect(plus.grants.maxWrites).toBe(Number.POSITIVE_INFINITY);
    expect(plus.programs.max).toBe(Number.POSITIVE_INFINITY);
    expect(plus.team.max).toBe(Number.POSITIVE_INFINITY);
    expect(plus.aiAgents.rateLimit).toBe(30);
    expect(getProWorkflowLimits('plus')).toEqual({
      form990Prep: false,
      auditPackets: false,
      fullGrantReports: false,
      donorIntelligence: false,
    });
  });

  it('includes unlimited team seats on every canonical tier (flat organization pricing, no per-seat caps)', () => {
    for (const tier of CANONICAL) {
      expect(getTierLimits(tier).team.max).toBe(Number.POSITIVE_INFINITY);
    }
  });

  it('plus does NOT include the pro-and-above surfaces: videos stay off', () => {
    expect(getTierLimits('plus').videos.accessible).toBe(false);
    expect(getTierLimits('pro').videos.accessible).toBe(true);
  });

  it('every tier defines the caps the UI reads, so a missing key never renders as unlimited', () => {
    for (const tier of CANONICAL) {
      const lim = getTierLimits(tier);
      for (const key of ['events', 'campaigns', 'programs', 'team', 'grants', 'aiAgents']) {
        expect(lim[key], `${tier}.${key} missing from manifest`).toBeDefined();
      }
      expect(typeof lim.aiAgents.rateLimit, `${tier}.aiAgents.rateLimit`).toBe('number');
    }
  });

  it('caps rise (never fall) as tiers rise, so upgrading can never take capability away', () => {
    const numeric = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
    const paths: Array<[string, string]> = [
      ['events', 'max'],
      ['campaigns', 'max'],
      ['programs', 'max'],
      ['team', 'max'],
      ['aiAgents', 'rateLimit'],
      ['grants', 'maxWrites'],
    ];
    for (const [group, key] of paths) {
      const free = numeric((getTierLimits('free')[group] || {})[key]);
      const plus = numeric((getTierLimits('plus')[group] || {})[key]);
      const pro = numeric((getTierLimits('pro')[group] || {})[key]);
      const verified = numeric((getTierLimits('verified')[group] || {})[key]);
      expect(plus, `plus.${group}.${key} below free`).toBeGreaterThanOrEqual(free);
      expect(pro, `pro.${group}.${key} below plus`).toBeGreaterThanOrEqual(plus);
      expect(verified, `verified.${group}.${key} below pro`).toBeGreaterThanOrEqual(pro);
    }
  });

  it('pro and enterprise unlock Form 990 prep, audit packets, full grant reports, and Donor Intelligence', () => {
    for (const tier of ['pro', 'enterprise', 'verified'] as const) {
      expect(getProWorkflowLimits(tier)).toEqual({
        form990Prep: true,
        auditPackets: true,
        fullGrantReports: true,
        donorIntelligence: true,
      });
    }
  });

  it('normalizes the manifest\'s "unlimited" sentinel into Infinity, not the string', () => {
    // A leaked "unlimited" string would compare falsely against numeric usage
    // (`used < "unlimited"` is false), silently locking out a paid workspace.
    const seen: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (typeof node === 'string' && node === 'unlimited') seen.push(path);
      else if (node && typeof node === 'object') {
        for (const [k, v] of Object.entries(node as Record<string, unknown>))
          walk(v, `${path}.${k}`);
      }
    };
    for (const tier of CANONICAL) walk(getTierLimits(tier), tier);
    expect(seen).toEqual([]);
  });
});

describe('meetsTierRequirement — the gate callers actually use', () => {
  it('lets a tier meet its own requirement', () => {
    for (const tier of CANONICAL) {
      expect(meetsTierRequirement(tier, tier)).toBe(true);
    }
  });

  it('lets a higher tier meet a lower requirement', () => {
    expect(meetsTierRequirement('plus', 'free')).toBe(true);
    expect(meetsTierRequirement('pro', 'free')).toBe(true);
    expect(meetsTierRequirement('pro', 'plus')).toBe(true);
    expect(meetsTierRequirement('verified', 'free')).toBe(true);
    expect(meetsTierRequirement('verified', 'plus')).toBe(true);
    expect(meetsTierRequirement('verified', 'pro')).toBe(true);
  });

  it('refuses a lower tier against a higher requirement', () => {
    expect(meetsTierRequirement('free', 'plus')).toBe(false);
    expect(meetsTierRequirement('free', 'pro')).toBe(false);
    expect(meetsTierRequirement('free', 'verified')).toBe(false);
    expect(meetsTierRequirement('plus', 'pro')).toBe(false);
    expect(meetsTierRequirement('plus', 'verified')).toBe(false);
    expect(meetsTierRequirement('pro', 'verified')).toBe(false);
  });

  it('ranks every alias the same as its target, so an alias cannot skip the gate', () => {
    for (const [alias, target] of Object.entries(manifest.aliases)) {
      expect(meetsTierRequirement(alias, target)).toBe(true);
      expect(meetsTierRequirement(target, alias)).toBe(true);
    }
  });

  it('treats an unknown current tier as the FLOOR, never as satisfying a paid gate', () => {
    for (const bogus of [
      'platinum',
      '',
      null as unknown as string,
      undefined as unknown as string,
    ]) {
      expect(meetsTierRequirement(bogus, 'pro')).toBe(false);
      expect(meetsTierRequirement(bogus, 'verified')).toBe(false);
    }
  });

  it('treats an unknown REQUIRED tier as rank 0 — a typo opens the gate, so callers must use real names', () => {
    // Documents a sharp edge deliberately: `meetsTierRequirement(x, 'Pro')`
    // (wrong case) passes for everyone. Anything guarding money must use a
    // canonical tier name, and this test is the reminder.
    expect(meetsTierRequirement('free', 'Pro')).toBe(true);
    expect(meetsTierRequirement('free', 'typo-tier')).toBe(true);
  });
});

describe('TIER_LIMITS table', () => {
  it('exposes every canonical tier and every alias as a key', () => {
    for (const tier of CANONICAL) expect(TIER_LIMITS[tier]).toBeDefined();
    for (const alias of Object.keys(manifest.aliases)) expect(TIER_LIMITS[alias]).toBeDefined();
  });

  it('has a rank entry for every key it exposes, so no plan is unrankable', () => {
    for (const key of Object.keys(TIER_LIMITS)) {
      expect(manifest.tierRank[key], `tierRank missing ${key}`).toBeDefined();
    }
  });
});

describe('Widget & task autonomy tier limits', () => {
  it('enforces Standard (free) widget and task autonomy rules: default widgets only, Suggest mode only, no per-task unit count', () => {
    const free = getWidgetTierLimits('free');
    expect(free.customMax).toBe(0);
    expect(free.canCreateCustom).toBe(false);
    expect(free.canInstallShared).toBe(false);
    expect(free.canInstallKits).toBe(false);
    expect(free.canAuthorKits).toBe(false);
    expect(free.allowedLevels).toEqual(['suggest']);
    expect(free.monthlyTaskUnits).toBe(Number.POSITIVE_INFINITY);
    expect(free.canRunLargeTasks).toBe(false);

    expect(canCreateCustomWidget('free', 0)).toBe(false);
    expect(canUseWidgetLevel('free', 'suggest')).toBe(true);
    expect(canUseWidgetLevel('free', 'approve')).toBe(false);
    expect(canUseWidgetLevel('free', 'auto')).toBe(false);
  });

  it('enforces Plus ($50/mo) widget and task autonomy rules: up to 5 custom widgets, shared kits install, Suggest + Approve, no per-task unit cap', () => {
    const plus = getWidgetTierLimits('plus');
    expect(plus.customMax).toBe(5);
    expect(plus.canCreateCustom).toBe(true);
    expect(plus.canInstallShared).toBe(true);
    expect(plus.canInstallKits).toBe(true);
    expect(plus.canAuthorKits).toBe(false);
    expect(plus.allowedLevels).toEqual(['suggest', 'approve']);
    expect(plus.monthlyTaskUnits).toBe(Number.POSITIVE_INFINITY);
    expect(plus.canRunLargeTasks).toBe(true);

    expect(canCreateCustomWidget('plus', 0)).toBe(true);
    expect(canCreateCustomWidget('plus', 4)).toBe(true);
    expect(canCreateCustomWidget('plus', 5)).toBe(false);
    expect(canUseWidgetLevel('plus', 'suggest')).toBe(true);
    expect(canUseWidgetLevel('plus', 'approve')).toBe(true);
    expect(canUseWidgetLevel('plus', 'auto')).toBe(false);
  });

  it('enforces Pro and Enterprise widget and task autonomy rules: unlimited custom widgets, Auto mode, large tasks', () => {
    for (const tier of ['pro', 'enterprise', 'verified'] as const) {
      const lim = getWidgetTierLimits(tier);
      expect(lim.customMax).toBe(Number.POSITIVE_INFINITY);
      expect(lim.canCreateCustom).toBe(true);
      expect(lim.canInstallShared).toBe(true);
      expect(lim.canInstallKits).toBe(true);
      expect(lim.canAuthorKits).toBe(true);
      expect(lim.allowedLevels).toEqual(['suggest', 'approve', 'auto']);
      expect(lim.monthlyTaskUnits).toBe(Number.POSITIVE_INFINITY);
      expect(lim.canRunLargeTasks).toBe(true);

      expect(canCreateCustomWidget(tier, 100)).toBe(true);
      expect(canUseWidgetLevel(tier, 'suggest')).toBe(true);
      expect(canUseWidgetLevel(tier, 'approve')).toBe(true);
      expect(canUseWidgetLevel(tier, 'auto')).toBe(true);
    }
  });
});
