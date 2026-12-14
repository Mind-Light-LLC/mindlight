import { describe, expect, it } from 'vitest';
import {
  OUTBOUND_DOC_CATEGORIES,
  OUTBOUND_DOC_OPTIONS,
  buildOutboundDocDraft,
  filterOutboundDocs,
} from './outboundDocTemplates';

describe('outboundDocTemplates', () => {
  it('exposes the four standardized categories: Outreach, Finance, Campaigns, and Operations', () => {
    expect(OUTBOUND_DOC_CATEGORIES.map((c) => c.key)).toEqual([
      'all',
      'outreach',
      'finance',
      'campaigns',
      'operations',
    ]);
    expect(filterOutboundDocs('outreach').some((o) => o.kind === 'donor_email')).toBe(true);
    expect(filterOutboundDocs('outreach').some((o) => o.kind === 'mass_email')).toBe(true);
    expect(filterOutboundDocs('finance').every((o) => o.category === 'finance')).toBe(true);
    expect(filterOutboundDocs('campaigns').every((o) => o.category === 'campaigns')).toBe(true);
    expect(filterOutboundDocs('operations').some((o) => o.kind === 'program_sheet')).toBe(true);
    expect(filterOutboundDocs('operations').some((o) => o.kind === 'sign_in_sheet')).toBe(true);
  });

  it('builds editable, grounded drafts for every outbound document kind', () => {
    for (const option of OUTBOUND_DOC_OPTIONS) {
      const draft = buildOutboundDocDraft(option.kind, 'San Lorenzo Family Help Center');
      expect(draft.title).toBe(option.title);
      expect(draft.autoStream).toBe(false);
      expect(draft.initialBody).toContain('San Lorenzo Family Help Center');
      expect(draft.prompt.length).toBeGreaterThan(20);
    }
  });
});
