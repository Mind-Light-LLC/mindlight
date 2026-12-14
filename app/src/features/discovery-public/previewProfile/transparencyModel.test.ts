import { describe, expect, it } from 'vitest';
import {
  resolveSpendingSplit,
  resolveTransparency,
  resolveTransparencyDocuments,
} from './transparencyModel';

describe('resolveSpendingSplit', () => {
  it('reads a percent triple as percentages', () => {
    const split = resolveSpendingSplit({ program: 82, admin: 11, fundraising: 7 });
    expect(split).toMatchObject({ program: 82, admin: 11, fundraising: 7, hasRemainder: false });
  });

  it('scales a fraction triple rather than printing "0.82% to programs"', () => {
    // Enrichment passes have written these as fractions. Rendering 0.82 as a
    // percentage is absurd on its face; rendering it as 82% is what was meant.
    const split = resolveSpendingSplit({ program: 0.82, admin: 0.11, fundraising: 0.07 });
    expect(split?.program).toBe(82);
    expect(split?.admin).toBe(11);
    expect(split?.fundraising).toBe(7);
  });

  it('names the remainder instead of rounding it away', () => {
    // Three shares that fall short of 100 mean something is not broken out.
    // Hiding that would make the bar claim a completeness it does not have.
    const split = resolveSpendingSplit({ program: 70, admin: 10, fundraising: 5 });
    expect(split?.hasRemainder).toBe(true);
    expect(split?.remainder).toBe(15);
  });

  it('rebases a triple that sums past 100 rather than overflowing the bar', () => {
    const split = resolveSpendingSplit({ program: 90, admin: 30, fundraising: 30 });
    const total = (split?.program ?? 0) + (split?.admin ?? 0) + (split?.fundraising ?? 0);
    expect(Math.round(total)).toBe(100);
  });

  it('returns null when nothing was published', () => {
    expect(resolveSpendingSplit({})).toBeNull();
    expect(resolveSpendingSplit({ program: null, admin: '', fundraising: undefined })).toBeNull();
  });

  it('accepts one share alone, with the rest named as not broken out', () => {
    const split = resolveSpendingSplit({ program: 88 });
    expect(split?.program).toBe(88);
    expect(split?.remainder).toBe(12);
  });
});

describe('resolveTransparencyDocuments', () => {
  it('lists only documents that exist, in reading order', () => {
    const docs = resolveTransparencyDocuments({
      tax_form_990_url: 'https://example.org/990.pdf',
      nccs_url: 'https://nccs.urban.org/org/123',
    });
    expect(docs.map((d) => d.id)).toEqual(['form990', 'nccs']);
  });

  it('falls back to compliance_990_url for the same document', () => {
    const docs = resolveTransparencyDocuments({
      compliance_990_url: 'https://example.org/990.pdf',
    });
    expect(docs[0]?.id).toBe('form990');
  });

  it('drops anything that is not an http(s) link', () => {
    const docs = resolveTransparencyDocuments({
      tax_form_990_url: 'see our office',
      annual_report_url: '   ',
      guidestar_url: 'javascript:alert(1)',
    });
    expect(docs).toEqual([]);
  });
});

describe('resolveTransparency', () => {
  it('is empty for an organization that published nothing', () => {
    expect(resolveTransparency({ name: 'Hope Harbor' }).isEmpty).toBe(true);
  });

  it('is not empty once any one part exists', () => {
    expect(resolveTransparency({ people_served_annually: 1200 }).isEmpty).toBe(false);
    expect(resolveTransparency({ annual_revenue: 850000 }).isEmpty).toBe(false);
    expect(
      resolveTransparency({ guidestar_url: 'https://www.guidestar.org/profile/1' }).isEmpty,
    ).toBe(false);
  });

  it('needs both halves of the impact unit before it claims one', () => {
    // "A week of meals" with no price, or a price with no name, is not a
    // sentence anybody can read.
    expect(resolveTransparency({ impact_item_name: 'A week of meals' }).impact).toBeNull();
    expect(resolveTransparency({ impact_item_cost: 50 }).impact).toBeNull();
    expect(
      resolveTransparency({ impact_item_name: 'A week of meals', impact_item_cost: 50 }).impact,
    ).toEqual({ item: 'A week of meals', cost: 50 });
  });

  it('never carries the platform grade or the estimated tier', () => {
    // The database calls these "auto-calculated" and "AI-estimated". Publishing
    // our judgement of an organization on its own page is a product decision
    // nobody has made, and it is not one a rendering layer makes by reading a
    // column that happens to be granted.
    const model = resolveTransparency({
      financial_grade: 'A+',
      transparency_tier: 'platinum',
    }) as unknown as Record<string, unknown>;
    expect(JSON.stringify(model)).not.toContain('A+');
    expect(JSON.stringify(model)).not.toContain('platinum');
    expect(model.isEmpty).toBe(true);
  });

  it('falls back from annual_revenue to revenue', () => {
    expect(resolveTransparency({ revenue: 400000 }).annualRevenue).toBe(400000);
    expect(resolveTransparency({ annual_revenue: 1, revenue: 2 }).annualRevenue).toBe(1);
  });
});
