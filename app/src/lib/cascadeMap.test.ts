import { describe, it, expect } from 'vitest';
import { CASCADE_MAP, type Domain } from './cascadeMap';

// ── Tests ──────────────────────────────────────────────────────────────────
describe('CASCADE_MAP', () => {
  const NONPROFIT_ID = 'np-test';

  // All domains defined in the type
  const ALL_DOMAINS: Domain[] = [
    'grants',
    'donations',
    'campaigns',
    'events',
    'team',
    'funds',
    'goals',
    'programs',
    'nonprofit',
    'toolkit',
  ];

  it('has an entry for every domain', () => {
    ALL_DOMAINS.forEach((domain) => {
      expect(CASCADE_MAP).toHaveProperty(domain);
      expect(typeof CASCADE_MAP[domain]).toBe('function');
    });
  });

  it('each domain returns an array of query keys', () => {
    ALL_DOMAINS.forEach((domain) => {
      const keys = CASCADE_MAP[domain](NONPROFIT_ID);
      expect(Array.isArray(keys)).toBe(true);
      keys.forEach((key) => {
        expect(Array.isArray(key)).toBe(true);
        expect(key.length).toBeGreaterThan(0);
      });
    });
  });

  // ── Grants cascade ─────────────────────────────────────────────────
  describe('grants', () => {
    it('cascades to financials, campaigns, dashboard, goals, programs, funds', () => {
      const keys = CASCADE_MAP.grants(NONPROFIT_ID);
      expect(keys).toHaveLength(6);

      const flatKeys = keys.map((k) => k[0]);
      expect(flatKeys).toContain('financials');
      expect(flatKeys).toContain('campaigns');
      expect(flatKeys).toContain('dashboard');
      expect(flatKeys).toContain('goals');
      expect(flatKeys).toContain('programs');
      expect(flatKeys).toContain('funds');
    });

    it('includes nonprofitId in scoped keys', () => {
      const keys = CASCADE_MAP.grants(NONPROFIT_ID);
      const scopedKeys = keys.filter((k) => k.includes(NONPROFIT_ID));
      // campaigns, dashboard, goals, programs, funds all include nonprofitId
      expect(scopedKeys.length).toBeGreaterThanOrEqual(5);
    });
  });

  // ── Donations cascade ──────────────────────────────────────────────
  describe('donations', () => {
    it('cascades to financials, campaigns, funds, programs, events, dashboard', () => {
      const keys = CASCADE_MAP.donations(NONPROFIT_ID);
      expect(keys).toHaveLength(6);
      const flatKeys = keys.map((k) => k[0]);
      expect(flatKeys).toContain('financials');
      expect(flatKeys).toContain('campaigns');
      expect(flatKeys).toContain('funds');
      expect(flatKeys).toContain('programs');
      expect(flatKeys).toContain('events');
      expect(flatKeys).toContain('dashboard');
    });
  });

  // ── Campaigns cascade ──────────────────────────────────────────────
  describe('campaigns', () => {
    it('cascades to dashboard, grants, events, programs, donations', () => {
      const keys = CASCADE_MAP.campaigns(NONPROFIT_ID);
      expect(keys).toHaveLength(5);
    });
  });

  // ── Events cascade ─────────────────────────────────────────────────
  describe('events', () => {
    it('cascades to dashboard, campaigns, financials, donations', () => {
      const keys = CASCADE_MAP.events(NONPROFIT_ID);
      expect(keys).toHaveLength(4);
    });
  });

  // ── Team cascade ───────────────────────────────────────────────────
  describe('team', () => {
    it('cascades to dashboard, grants, events, programs, campaigns', () => {
      const keys = CASCADE_MAP.team(NONPROFIT_ID);
      expect(keys).toHaveLength(5);
    });
  });

  // ── Funds cascade ──────────────────────────────────────────────────
  describe('funds', () => {
    it('cascades to financials, dashboard, donations, grants, goals', () => {
      const keys = CASCADE_MAP.funds(NONPROFIT_ID);
      expect(keys).toHaveLength(5);
    });
  });

  // ── Goals cascade ──────────────────────────────────────────────────
  describe('goals', () => {
    it('cascades to financials, grants, dashboard, programs', () => {
      const keys = CASCADE_MAP.goals(NONPROFIT_ID);
      expect(keys).toHaveLength(4);
    });
  });

  // ── Programs cascade ───────────────────────────────────────────────
  describe('programs', () => {
    it('cascades to grants, goals, dashboard, financials, campaigns, donations', () => {
      const keys = CASCADE_MAP.programs(NONPROFIT_ID);
      expect(keys).toHaveLength(6);
    });
  });

  // ── Nonprofit cascade ──────────────────────────────────────────────
  describe('nonprofit', () => {
    it('cascades to detail, list, grants, dashboard', () => {
      const keys = CASCADE_MAP.nonprofit(NONPROFIT_ID);
      expect(keys).toHaveLength(4);
      // Should include nonprofits.detail(id) and nonprofits.list()
      expect(keys[0]).toEqual(['nonprofits', 'detail', NONPROFIT_ID]);
      expect(keys[1]).toEqual(['nonprofits', 'list']);
    });
  });

  // ── Toolkit cascade ────────────────────────────────────────────────
  describe('toolkit', () => {
    it('cascades only to dashboard', () => {
      const keys = CASCADE_MAP.toolkit(NONPROFIT_ID);
      expect(keys).toHaveLength(1);
      expect(keys[0]).toEqual(['dashboard', NONPROFIT_ID]);
    });
  });

  // ── Edge case: Unknown domain ──────────────────────────────────────
  it('returns undefined for unknown domain key access', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((CASCADE_MAP as any)['nonexistent']).toBeUndefined();
  });
});
