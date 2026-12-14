import { describe, expect, it } from 'vitest';

import SEO_CONFIG from '@/config/seo';
import { collectClaimCopy, FORBIDDEN_SECURITY_OVERCLAIMS } from './securityClaims';
import { collectSecurityDataCopy } from './securityData';

function collectSecurityPageCopy(): string {
  const seoSecurity = SEO_CONFIG['/security']?.description ?? '';
  const seoTrust = SEO_CONFIG['/why-trust-us']?.description ?? '';
  return [collectClaimCopy(), collectSecurityDataCopy(), seoSecurity, seoTrust]
    .join('\n')
    .toLowerCase();
}

describe('security page copy overclaims', () => {
  it('does not contain known overclaim strings', () => {
    const copy = collectSecurityPageCopy();
    for (const needle of FORBIDDEN_SECURITY_OVERCLAIMS) {
      expect(copy, needle).not.toContain(needle);
    }
  });

  it('keeps /security SEO aligned with the artifact', () => {
    const description = SEO_CONFIG['/security'].description.toLowerCase();
    expect(description).toContain('stores');
    expect(description).toContain('model provider');
    expect(description).toContain('soc 2');
    expect(description).toContain('penetration test');
    expect(description).not.toContain('bank-grade');
    expect(description).not.toContain('soc 2 compliance roadmap');
  });
});
