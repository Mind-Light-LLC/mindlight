import { describe, expect, it } from 'vitest';
import { isAssertionActive, isAssertionPublic, type OrgAssertion } from './operatingRecord';

describe('operatingRecord', () => {
  const baseAssertion: OrgAssertion = {
    id: '11111111-1111-1111-1111-111111111111',
    nonprofit_id: 'test-org',
    tenant_id: 'test-org',
    entity_domain: 'programs',
    field_key: 'programs.capacity',
    value_scalar: '100',
    value_structured: { count: 100 },
    provided_or_inferred: 'provided',
    verification_level: 'L2',
    confidence: 1.0,
    source_system: 'mindlight',
    observed_at: '2026-09-01T00:00:00Z',
    recorded_at: '2026-09-01T00:00:00Z',
    valid_from: '2026-09-01T00:00:00Z',
    valid_to: null,
    content_hash: 'abc123hash',
    publication_state: 'public',
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z',
  };

  it('correctly evaluates active assertions', () => {
    expect(isAssertionActive(baseAssertion)).toBe(true);

    const superseded = { ...baseAssertion, valid_to: '2026-09-02T00:00:00Z' };
    expect(isAssertionActive(superseded)).toBe(false);

    const deleted = { ...baseAssertion, deleted_at: '2026-09-02T00:00:00Z' };
    expect(isAssertionActive(deleted)).toBe(false);
  });

  it('correctly evaluates public assertions', () => {
    expect(isAssertionPublic(baseAssertion)).toBe(true);

    const privateAssertion = { ...baseAssertion, publication_state: 'private' as const };
    expect(isAssertionPublic(privateAssertion)).toBe(false);

    const supersededPublic = {
      ...baseAssertion,
      valid_to: '2026-09-02T00:00:00Z',
      publication_state: 'public' as const,
    };
    expect(isAssertionPublic(supersededPublic)).toBe(false);
  });
});
