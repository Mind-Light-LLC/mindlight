import { describe, expect, it } from 'vitest';
import { LANDING_LEGAL_DOCS, LANDING_LEGAL_TAB_ORDER } from './landingLegalData';

describe('landingLegalData', () => {
  it('exposes Privacy, Terms, and Legal documents grounded in canonical legalContent without em dashes', () => {
    expect(LANDING_LEGAL_TAB_ORDER).toEqual(['privacy', 'terms', 'legal']);

    for (const key of LANDING_LEGAL_TAB_ORDER) {
      const doc = LANDING_LEGAL_DOCS[key];
      expect(doc.content.length).toBeGreaterThan(500);
      expect(doc.summary).not.toContain('\u2014');
      expect(doc.content).not.toContain('\u2014');
      expect(doc.content).not.toMatch(/mindlight\.(org|com)/i);
      expect(doc.content.startsWith('# ')).toBe(false);
    }

    expect(LANDING_LEGAL_DOCS.privacy.content).toContain('Amazon Web Services');
    expect(LANDING_LEGAL_DOCS.terms.content).toContain('Section 230 Notice');
    expect(LANDING_LEGAL_DOCS.legal.content).toContain('© 2026 Mind Light, P.B.C.');
    expect(LANDING_LEGAL_DOCS.legal.content).toContain('California AB 488');
    expect(LANDING_LEGAL_DOCS.legal.content).toContain('Message and data rates may apply.');
  });
});
